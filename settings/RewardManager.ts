import {ActionRowBuilder, ButtonBuilder, ButtonStyle, Colors, EmbedBuilder, Guild, GuildMember, LabelBuilder, Message, MessageEditOptions, MessageFlags, MessageReplyOptions, PermissionFlagsBits, Snowflake, TextDisplayBuilder} from "discord.js";
import {ServerContext} from "./ServerContext.js";
import {db} from "../db/DataBaseManager.js";
import {getServerContext} from "./BotSettingProvider.js";
import {SettingContainer} from "./SettingContainer.js";
import {Ref} from "../util/ReferenceableObject.js";
import {client} from "../PointManager.js";
import {InteractableMessage} from "../message/InteractableMessage.js";
import {RadioGroupOptionBuilder} from "@discordjs/builders";
import {CommandError} from "../message/CommandError.js";
import {requestConfirmation} from "../message/MessageUtils.js";

export type RewardAnswer = Readonly<{
	type: string,
	role_type: string,
	role_amount: number,
	role_id: string
}>;

export class RewardManager extends SettingContainer<{role_id: string, type: "points" | "wins", count: number}[]> {
	private readonly guild: Guild;
	private rewards: Reward[] = [];
	private hierarchy: number[] = [];

	constructor(ref: Ref<{role_id: string, type: "points" | "wins", count: number}[]>, guild: Guild) {
		super(ref);
		this.guild = guild;
		this.refresh();
	}

	async showRewardList(reply: (content: MessageEditOptions & MessageReplyOptions) => Promise<Message>): Promise<void> {
		const embed = new EmbedBuilder();
		embed.setAuthor({name: `Available reward roles`, iconURL: this.guild.iconURL() ?? undefined});
		embed.setDescription(this.rewards.length === 0 ? "None" : this.hierarchy.map(i => `<@&${this.rewards[i].role_id}> • Reach ${this.rewards[i].count} ${this.rewards[i].type}`).join("\n"));
		embed.setColor(Colors.Blurple).setTimestamp();
		await reply({embeds: [embed]});
	}

	async calculateEligibleRoles(member: Snowflake) {
		const total = db.total.get({guild: this.guild.id, member});
		const roles: Reward[] = [];
		for (const reward of this.rewards) {
			if (total[reward.type] >= reward.count) {
				roles.push(reward);
			}
		}
		return roles;
	}

	filterByHierarchy(roles: Reward[]): Reward[] {
		let highestPoints: {amount: number, obj: Reward | null} = {amount: -1, obj: null};
		let highestWins: {amount: number, obj: Reward | null} = {amount: -1, obj: null};
		for (const role of roles) {
			if (role.type === "points" && role.count > highestPoints.amount) {
				highestPoints.amount = role.count;
				highestPoints.obj = role;
			} else if (role.type === "wins" && role.count > highestWins.amount) {
				highestWins.amount = role.count;
				highestWins.obj = role;
			}
		}
		let filtered: Reward[] = [];
		highestPoints.obj !== null && filtered.push(highestPoints.obj);
		highestWins.obj !== null && filtered.push(highestWins.obj);
		return filtered;
	}

	getProgress(member: Snowflake): {role: Snowflake, has: number, needs: number}[] {
		const total = db.total.get({guild: this.guild.id, member});
		const progress: {role: Snowflake, has: number, needs: number}[] = [];
		for (const id of this.hierarchy) {
			const reward = this.rewards[id];
			if (total[reward.type] < reward.count) {
				if (progress[(reward.type === "points" ? 0 : 1)]) continue;
				progress[(reward.type === "points" ? 0 : 1)] = {role: reward.role_id, has: total[reward.type], needs: reward.count};
			}
		}
		return progress;
	}

	private refresh() {
		let winCache: number[] = [];
		let pointCache: number[] = [];
		this.rewards = [];
		for (const data of this.ref.get()) {
			this.rewards.push(new Reward(data.role_id, data.type, data.count));
			if (data.type === "wins") {
				winCache.push(this.rewards.length - 1);
			} else {
				pointCache.push(this.rewards.length - 1);
			}
		}
		winCache.sort((a, b) => this.rewards[a].count - this.rewards[b].count);
		pointCache.sort((a, b) => this.rewards[a].count - this.rewards[b].count);
		this.hierarchy = winCache.concat(pointCache);
	}

	async checkChanges(member: GuildMember, type: string, from: number, to: number): Promise<RewardAnswer[]> {
		if (member.guild.id !== this.guild.id) {
			throw new Error("Can only modify member belonging to target guild");
		}

		const context = getServerContext(member.guild);
		if (!context) return [];

		let changes: RewardAnswer[] = [];
		for (const reward of this.rewards) {
			changes = reward.checkChange(context, member, type, from, to, changes);
		}

		if (context.rewardMode.is("highest")) {
			setTimeout(() => this.applyHierarchy(member, changes), 2000);
		}

		return changes;
	}

	private applyHierarchy(member: GuildMember, changes: RewardAnswer[]) {
		if (changes.length === 0) return;
		let lowestPoints = Infinity;
		let lowestWins = Infinity;
		for (const reward of changes) {
			const index = this.hierarchy.findIndex(r => r === this.rewards.findIndex(r => r.role_id === reward.role_id));
			if (index === -1) {
				throw new Error("Reward not found in hierarchy");
			}
			if (reward.role_type === "points" && index < lowestPoints) {
				lowestPoints = index;
			} else if (reward.role_type === "wins" && index < lowestWins) {
				lowestWins = index;
			}
		}
		const replacePoints = this.hierarchy[lowestPoints - 1];
		const replaceWins = this.hierarchy[lowestWins - 1];
		if (changes[0].type === "Added") {
			if (replacePoints !== undefined && this.rewards[replacePoints].type === "points") {
				member.roles.remove(this.rewards[replacePoints].role_id, "Meets higher criteria").catch(console.error);
			}
			if (replaceWins !== undefined && this.rewards[replaceWins].type === "wins") {
				member.roles.remove(this.rewards[replaceWins].role_id, "Meets higher criteria").catch(console.error);
			}
		} else {
			if (replacePoints !== undefined && this.rewards[replacePoints].type === "points") {
				member.roles.add(this.rewards[replacePoints].role_id, "No longer meets higher criteria").catch(console.error);
			}
			if (replaceWins !== undefined && this.rewards[replaceWins].type === "wins") {
				member.roles.add(this.rewards[replaceWins].role_id, "No longer meets higher criteria").catch(console.error);
			}
		}
	}

	async warnings(): Promise<string[]> {
		if (this.rewards.length === 0) return [];

		let issues = [];
		if (client.user && !(await this.guild.members.fetch(client.user).catch(() => null))?.permissions.has(PermissionFlagsBits.ManageRoles))
			issues.push("I don't have permission to manage roles");
		for (const reward of this.rewards) {
			const role = await this.guild.roles.fetch(reward.role_id).catch(() => null);
			if (!role) issues.push(`Role ${reward.role_id} not found`);
			else if (!role.editable) issues.push(`I don't have permission to give out ${role}`);
		}
		return [];
	}

	getElement(_: string, message: InteractableMessage) {
		const viewButton = message.createButton({style: ButtonStyle.Secondary, label: "View Rewards", emoji: {name: "📄"}}, async interaction => {
			await interaction.deferReply({flags: MessageFlags.Ephemeral});
			await this.showRewardList(interaction.editReply.bind(interaction));
			return false;
		});

		const addButton = message.createModalButton({style: ButtonStyle.Success, label: "Add Reward", emoji: {name: "➕"}},
			builder => builder.setTitle("Add Reward Role").addLabelComponents(
				new LabelBuilder({label: "Role to give out", description: "This role will be given to members when they reach the specified goal."}).setRoleSelectMenuComponent(
					builder => builder.setCustomId("role").setPlaceholder("Select Role").setRequired(true)
				),
				new LabelBuilder({label: "Type of reward"}).setRadioGroupComponent(
					builder => builder.setCustomId("type").addOptions(
						new RadioGroupOptionBuilder({label: "Points", value: "points", description: "The reward is based on the amount of points a member has.", default: true}),
						new RadioGroupOptionBuilder({label: "Wins", value: "wins", description: "The reward is based on the amount of wins a member has."})
					).setRequired(true)
				),
				new LabelBuilder({label: "Required Amount", description: "The amount of points or wins a member must have to receive the reward."}).setTextInputComponent(
					builder => builder.setCustomId("amount").setPlaceholder("Enter required amount").setRequired(true).setMinLength(1)
				)
			),
			async interaction => {
				if (!(interaction.member instanceof GuildMember)) return false;
				const role = interaction.fields.getSelectedRoles("role", true).first();
				const type = interaction.fields.getRadioGroup("type", true);
				if (!role || !isValidType(type)) throw new CommandError("Corrupt data received!");

				const amount = parseInt(interaction.fields.getTextInputValue("amount"));
				if (isNaN(amount) || amount < 1) throw new CommandError("Invalid amount, must be a positive number!");

				if (!interaction.member.permissions.has(PermissionFlagsBits.ManageRoles)) throw new CommandError("You don't have permission to manage roles!");
				if (interaction.member.roles.highest.position <= role.position && interaction.member.id !== this.guild.ownerId) throw new CommandError("You don't have permission to manage roles above your highest role!");

				const rewards = this.ref.get();
				const existing = rewards.find(r => r.role_id === role.id);
				if (existing && !await requestConfirmation(interaction, `The role ${role} already is a reward for ${existing.count} ${existing.type}.\nDo you want to change the reward to ${amount} ${type}?`)) return false;

				rewards.push({role_id: role.id, type, count: amount});
				this.ref.set(rewards);
				this.refresh();

				await interaction.editReply({components: [new TextDisplayBuilder({content: `Added ${role} as a reward for ${amount} ${type}`})]});
				return true;
			}
		);

		const removeButton = message.createModalButton({style: ButtonStyle.Danger, label: "Remove Reward", emoji: {name: "➖"}},
			builder => builder.setTitle("Remove Reward Role").addLabelComponents(
				new LabelBuilder({label: "Reward to remove"}).setRoleSelectMenuComponent(
					builder => builder.setCustomId("role").setPlaceholder("Select Role to remove").setRequired(true)
				)
			),
			async interaction => {
				if (!(interaction.member instanceof GuildMember)) return false;
				const role = interaction.fields.getSelectedRoles("role", true).first();
				if (!role) throw new CommandError("Corrupt data received!");

				if (!interaction.member.permissions.has(PermissionFlagsBits.ManageRoles)) throw new CommandError("You don't have permission to manage roles!");

				const rewards = this.ref.get();
				const index = rewards.findIndex(r => r.role_id === role.id);
				if (index === -1) throw new CommandError(`No reward found for ${role}!`);

				rewards.splice(index, 1);
				this.ref.set(rewards);
				this.refresh();

				await interaction.editReply({components: [new TextDisplayBuilder({content: `Removed ${role} as a reward`})]});
				return true;
			}
		);

		return () => new ActionRowBuilder<ButtonBuilder>().addComponents(viewButton, addButton, removeButton);
	}

	getHint(): string {
		return `Currently are ${this.rewards.length} rewards configured. Add or remove rewards using the buttons above!`;
	}
}

function isValidType(input: string): input is "points" | "wins" {
	return input === "points" || input === "wins";
}

export function normalizeChanges(changes: RewardAnswer[], add: RewardAnswer[]): RewardAnswer[] {
	for (const change of add) {
		const index = changes.findIndex(c => c.role_id === change.role_id);
		if (index === -1) {
			changes.push(change);
		} else {
			changes.splice(index, 1);
		}
	}
	return changes;
}

export class Reward {
	role_id: string;
	type: "wins" | "points";
	count: number;

	constructor(role_id: string, type: "points" | "wins", count: number) {
		this.role_id = role_id;
		this.type = type;
		this.count = count;
	}

	checkChange(context: ServerContext, member: GuildMember, type: string, from: number, to: number, changes: RewardAnswer[]) {
		if (this.type !== type) return changes;
		if (from < this.count && to >= this.count) {
			member.roles.add(this.role_id, `Reward for reaching ${this.count} ${this.type}`).then(() => {
				context.logAction(member.user, `Added role <@&${this.role_id}> for reaching ${this.count} ${this.type}`, Colors.Blurple);
			}).catch(console.error);
			changes.push({type: "Added", role_type: this.type, role_amount: this.count, role_id: this.role_id});
		} else if (from >= this.count && to < this.count) {
			member.roles.remove(this.role_id, `Reward for reaching ${this.count} ${this.type} was removed do to no longer meeting the requirement`).then(() => {
				context.logAction(member.user, `Removed role <@&${this.role_id}> for no longer meeting criteria`, Colors.Blurple);
			}).catch(console.error);
			changes.push({type: "Removed", role_type: this.type, role_amount: this.count, role_id: this.role_id});
		}
		return changes;
	}
}