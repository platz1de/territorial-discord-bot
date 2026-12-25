import {ActionRowBuilder, channelMention, ChannelSelectMenuBuilder, Guild, GuildMember, PermissionFlagsBits, Snowflake} from "discord.js";
import {Ref} from "../util/ReferenceableObject.js";
import {client} from "../PointManager.js";
import {SettingContainer} from "./SettingContainer.js";
import {ChannelType} from "discord-api-types/v10";
import {InteractableMessage} from "../message/InteractableMessage.js";
import {CommandError} from "../message/CommandError.js";

export class TextChannelSetting extends SettingContainer<Snowflake | null> {
	private readonly guild: Guild;

	constructor(ref: Ref<Snowflake | null>, guild: Guild) {
		super(ref);
		this.guild = guild;
	}

	exists(): boolean {
		return this.ref.get() !== null;
	}

	async fetch() {
		const raw = this.ref.get();
		if (raw === null) return null;
		const channel = await this.guild.channels.fetch(raw).catch(() => null);
		return channel && channel.isTextBased() ? channel : null;
	}

	async warnings() {
		if (this.ref.get() === null) return [];

		const channel = await this.fetch();
		if (channel === null) return [`Channel ${this.ref.get()} not found`];
		if (!channel.isTextBased()) return [`${channel} is not a text channel`];

		let permissionIssues = [];
		if (client.user && !channel.permissionsFor(client.user)?.has(PermissionFlagsBits.ViewChannel)) permissionIssues.push(`I don't have permission to view ${channel}`);
		if (client.user && !channel.isThread() && !channel.permissionsFor(client.user)?.has(PermissionFlagsBits.SendMessages)) permissionIssues.push(`I don't have permission to send messages in ${channel}`);
		if (client.user && channel.isThread() && !channel.permissionsFor(client.user)?.has(PermissionFlagsBits.SendMessagesInThreads)) permissionIssues.push(`I don't have permission to send messages to threads in ${channel}`);
		return permissionIssues;
	}

	getElement(title: string, message: InteractableMessage) {
		const select = new ChannelSelectMenuBuilder()
			.setMinValues(0)
			.setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.AnnouncementThread, ChannelType.PublicThread, ChannelType.PrivateThread)
			.setPlaceholder(`Select the ${title} channel`);

		message.addInteractiveComponent(select, async interaction => {
			if (!interaction.isChannelSelectMenu() || !(interaction.member instanceof GuildMember)) return false;
			if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
				throw new CommandError("You don't have permission to manage the guild!");
			}
			this.ref.set(interaction.values.length > 0 ? interaction.values[0] : null);
			return true;
		});

		return () => {
			const channel = this.ref.get();
			select.setDefaultChannels(channel ? [channel] : []);
			return new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(select);
		};
	}

	getHint(): string {
		const channel = this.ref.get();
		return `Current channel: ${channel ? channelMention(channel) : "None"}. Select a channel above to change value (value is optional)`;
	}
}