import {ColorResolvable, EmbedBuilder, Guild, GuildMember, Interaction, Message, Snowflake, TextChannel, User} from "discord.js";
import {type MultiplierSetting, ServerSetting, updateClanTag} from "../BotSettingProvider.js";
import {RewardManager} from "./RewardManager.js";
import {subscribe, unsubscribe} from "./GameDataDistributor.js";

export type LimitedServerSettings = Omit<ServerSetting, "multiplier" | "tag" | "webhooks">;

export class ServerContext {
	readonly guild: Guild;
	private readonly settings: ServerSetting;
	readonly rewards: RewardManager;

	constructor(guild: Guild, settings: ServerSetting) {
		this.guild = guild;
		this.settings = settings;
		this.rewards = new RewardManager(guild.id);
		this.rewards.loadRewards(settings);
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

	getClanTag(): string | null {
		return this.settings.tag;
	}

	setClanTag(clanTag: string | null) {
		updateClanTag(this, clanTag);
		this.settings.tag = clanTag;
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