import {ColorResolvable, EmbedBuilder, Guild, GuildMember, Interaction, Message, Snowflake, TextChannel, User} from "discord.js";
import {type MultiplierSetting, ServerSetting, updateClanTag} from "../BotSettingProvider.js";
import {RewardManager} from "./RewardManager.js";
import {subscribe, unsubscribe} from "./GameDataDistributor.js";
import {PointTransaction} from "./PointTransaction.js";

export type LimitedServerSettings = Pick<ServerSetting, "channel_id" | "claim_channel_description" | "log_channel_id" | "update_channel_id" | "mod_roles" | "factor_buttons" | "auto_points" | "win_feed">;

export class ServerContext {
	readonly guild: Guild;
	private readonly settings: ServerSetting;
	readonly rewards: RewardManager;

	constructor(guild: Guild, settings: ServerSetting) {
		this.guild = guild;
		this.settings = settings;
		this.rewards = new RewardManager(guild.id, settings.rewards);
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

	createPointTransaction(points: number, wins: number): PointTransaction {
		const multiplier = this.getActiveMultiplier();
		if (multiplier) {
			return new PointTransaction(this, points, wins, {name: "multiplier", factor: multiplier.amount});
		}
		return new PointTransaction(this, points, wins);
	}

	getClanTag(): string | null {
		return this.settings.tag;
	}

	setClanTag(clanTag: string | null) {
		updateClanTag(this, clanTag);
		this.settings.tag = clanTag;
	}

	isOnlyHighestRole() {
		return this.settings.roles === "highest";
	}

	toggleOnlyHighestRole() {
		this.settings.roles = this.settings.roles === "highest" ? "all" : "highest";
	}

	getActiveMultiplier(): MultiplierSetting | null {
		if (this.settings.multiplier === null) return null;
		if (this.settings.multiplier.end !== null && this.settings.multiplier.end < Date.now()) {
			this.settings.multiplier = null;
		}
		return this.settings.multiplier;
	}

	setMultiplier(multiplier: MultiplierSetting) {
		this.settings.multiplier = multiplier;
	}

	clearMultiplier() {
		this.settings.multiplier = null;
	}

	getWebhooks(): {clan: string, url: string, channel: Snowflake}[] {
		return this.settings.webhooks;
	}

	addWebhook(clan: string, url: string, channel: Snowflake) {
		subscribe(clan, url);
		this.settings.webhooks.push({clan, url, channel});
	}

	removeWebhook(clan: string, url: string) {
		unsubscribe(clan, url);
		this.settings.webhooks = this.settings.webhooks.filter(webhook => webhook.clan !== clan || webhook.url !== url);
	}

	async getWinFeedChannel() {
		if (this.settings.win_feed === null) return null;
		return this.guild.channels.fetch(this.settings.win_feed).catch(() => null);
	}

	setWinFeedChannel(channel: Snowflake | null) {
		this.settings.win_feed = channel;
	}

	async getClaimChannel() {
		if (this.settings.claim_channel === null) return null;
		return this.guild.channels.fetch(this.settings.claim_channel).catch(() => null);
	}

	setClaimChannel(channel: Snowflake | null) {
		this.settings.claim_channel = channel;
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