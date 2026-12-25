import {ColorResolvable, EmbedBuilder, Guild, GuildMember, Interaction, Message, PermissionFlagsBits, Snowflake, User} from "discord.js";
import {type MultiplierSetting, ServerSetting} from "./BotSettingProvider.js";
import {RewardManager} from "./RewardManager.js";
import {subscribe, unsubscribe} from "../util/GameDataDistributor.js";
import {PointTransaction} from "../util/PointTransaction.js";
import {TextChannelSetting} from "./TextChannelSetting.js";
import {ReferencableObject} from "../util/ReferenceableObject.js";
import {FactorButtonManager} from "./FactorButtonManager.js";
import {RoleListSetting, TextChannelListSetting} from "./ListSetting.js";
import {EnumSetting} from "./EnumSetting.js";
import {StringSetting} from "./StringSetting.js";

export class ServerContext {
	readonly guild: Guild;
	private readonly settings: ServerSetting;
	readonly clan: StringSetting;
	readonly modRoles: RoleListSetting;
	readonly logChannel: TextChannelSetting;
	readonly updateChannel: TextChannelSetting;
	readonly rewardMode: EnumSetting<"all" | "highest">;
	readonly rewards: RewardManager;
	readonly winFeed: TextChannelSetting;
	readonly claimChannel: TextChannelSetting;
	readonly claimChannelDescription: StringSetting;
	readonly factorButtons: FactorButtonManager;
	readonly entryChannels: TextChannelListSetting;

	constructor(guild: Guild, settings: ReferencableObject<ServerSetting>) {
		this.guild = guild;
		this.settings = settings.getRaw();
		this.clan = new StringSetting(settings.ref("tag"), 7, value => value.toUpperCase());
		this.modRoles = new RoleListSetting(settings.ref("mod_roles"));
		this.logChannel = new TextChannelSetting(settings.ref("log_channel_id"), guild);
		this.updateChannel = new TextChannelSetting(settings.ref("update_channel_id"), guild);
		this.rewardMode = new EnumSetting(settings.ref("roles"), ["all", "highest"]);
		this.rewards = new RewardManager(settings.ref("rewards"), guild);
		this.winFeed = new TextChannelSetting(settings.ref("win_feed"), guild);
		this.claimChannel = new TextChannelSetting(settings.ref("claim_channel"), guild);
		this.claimChannelDescription = new StringSetting(settings.ref("claim_channel_description"), 200);
		this.factorButtons = new FactorButtonManager(settings.ref("factor_buttons"));
		this.entryChannels = new TextChannelListSetting(settings.ref("channel_id"));
	}

	hasModAccess(interaction: Interaction | Message): boolean {
		if (!interaction.member || !(interaction.member instanceof GuildMember)) return false;
		return this.modRoles.hasAny(interaction.member) || interaction.member.permissions.has(PermissionFlagsBits.Administrator);
	}

	createPointTransaction(points: number, wins: number): PointTransaction {
		const multiplier = this.getActiveMultiplier();
		if (multiplier) {
			return new PointTransaction(this, points, wins, {name: "multiplier", factor: multiplier.amount});
		}
		return new PointTransaction(this, points, wins);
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
		this.logChannel.fetch().then(channel => channel && channel.send({
			embeds: [
				new EmbedBuilder().setAuthor({name: user.tag, iconURL: user.displayAvatarURL()})
					.setDescription(action).setColor(color).setTimestamp().toJSON()
			]
		}).catch(() => {}));
	}
}