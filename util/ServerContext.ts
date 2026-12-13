import {ColorResolvable, EmbedBuilder, Guild, GuildMember, Interaction, Message, TextChannel, User} from "discord.js";
import {type MultiplierSetting, ServerSetting, updateSettings} from "../BotSettingProvider.js";
import {RewardManager} from "./RewardManager.js";
import {BulkPointTransaction} from "./BulkPointTransaction.js";

export type LimitedServerSettings = Omit<ServerSetting, "multiplier">;

export class ServerContext {
	readonly guild: Guild;
	private readonly settings: ServerSetting;
	readonly rewards: RewardManager;

	constructor(guild: Guild, settings: ServerSetting) {
		this.guild = guild;
		this.settings = settings;
		this.rewards = new RewardManager(guild.id);
	}

	// TODO: remove undefined and null from this signature
	hasModAccess(interaction: Interaction | Message): boolean {
		if (!interaction.member || !(interaction.member instanceof GuildMember)) return false;
		for (const role of interaction.member.roles.cache.values() || []) {
			if (this.settings.mod_roles.includes(role.id)) {
				return true;
			}
		}
		return false;
	}

	// TODO: Replace usages of this with utility methods that handle the logic
	getSettings(): LimitedServerSettings {
		return this.settings;
	}

	createBulkTransaction(points: number, wins: number): BulkPointTransaction {
		return new BulkPointTransaction(this.guild, this.getActiveMultiplier(), points, wins);
	}

	getActiveMultiplier(): MultiplierSetting | null {
		if (this.settings.multiplier === null) return null;
		if (this.settings.multiplier.end !== null && this.settings.multiplier.end < Date.now()) {
			this.settings.multiplier = null;
			updateSettings();
		}
		return this.settings.multiplier;
	}

	setMultiplier(multiplier: MultiplierSetting) {
		this.settings.multiplier = multiplier;
		updateSettings();
	}

	clearMultiplier() {
		this.settings.multiplier = null;
		updateSettings();
	}

	async getClaimChannel() {
		if (this.settings.claim_channel === null) return null;
		return this.guild.channels.fetch(this.settings.claim_channel).catch(() => null);
	}

	getClaimFactors() {
		if (this.settings.factor_buttons.length === 0) {
			return [{name: "Claim Points", factor: 1}];
		}
		return this.settings.factor_buttons;
	}

	logAction(user: User, action: string, color: ColorResolvable) {
		const channel = this.guild.channels.cache.get(this.settings.log_channel_id);
		if (!(channel instanceof TextChannel)) return;
		channel.send({
			embeds: [
				new EmbedBuilder().setAuthor({name: user.tag, iconURL: user.displayAvatarURL()})
					.setDescription(action).setColor(color).setTimestamp().toJSON()
			]
		}).catch(console.error);
	}
}