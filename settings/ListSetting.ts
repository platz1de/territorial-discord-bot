import {ActionRowBuilder, channelMention, ChannelSelectMenuBuilder, Guild, GuildMember, MessageComponentInteraction, PermissionFlagsBits, roleMention, RoleSelectMenuBuilder, Snowflake} from "discord.js";
import {SettingContainer} from "./SettingContainer.js";
import {InteractableMessage} from "../message/InteractableMessage.js";
import {CommandError} from "../message/CommandError.js";
import {MessageActionRowComponentBuilder} from "@discordjs/builders";
import { ChannelType } from "discord-api-types/v10";
import {client} from "../PointManager.js";

export abstract class ListSetting<T, R extends MessageActionRowComponentBuilder> extends SettingContainer<T[]> {
	async warnings(guild: Guild) {
		return (await Promise.all(this.ref.get().map(id => this.validate(guild, id)))).flat();
	}

	protected abstract validate(guild: Guild, element: T) : Promise<string[]>;

	getElement(title: string, message: InteractableMessage) {
		const element = this.buildElement(title);

		message.addInteractiveComponent(element, async interaction => {
			if (!(interaction.member instanceof GuildMember)) return false;
			if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
				throw new CommandError("You don't have permission to manage the guild!");
			}

			const value = this.extractValue(interaction);
			if (value === null) return false;

			this.ref.set(value);
			return true;
		});

		return () => {
			this.updateElement(element);
			return new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(element);
		};
	}

	protected abstract buildElement(title: string): R;

	protected abstract updateElement(element: R): void;

	protected abstract extractValue(interaction: MessageComponentInteraction): T[] | null;
}

export class TextChannelListSetting extends ListSetting<Snowflake, ChannelSelectMenuBuilder> {
	has(channel: Snowflake) {
		return this.ref.get().includes(channel);
	}

	//TODO: Remove when we have a claim channel log setting
	/**
	 * @deprecated
	 */
	first() {
		const channels = this.ref.get();
		return channels.length > 0 ? channels[0] : null;
	}

	protected async validate(guild: Guild, id: Snowflake): Promise<string[]> {
		const channel = await guild.channels.fetch(id).catch(() => null);
		if (!channel) return [`Channel ${id} not found`];
		if (!channel.isTextBased()) return [`${channel} is not a text channel`];
		if (client.user && !channel.permissionsFor(client.user)?.has(PermissionFlagsBits.ViewChannel)) return [`I don't have permission to view ${channel}`];
		return [];
	}

	protected buildElement(title: string) {
		return new ChannelSelectMenuBuilder()
			.setMinValues(0)
			.setMaxValues(25)
			.setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.AnnouncementThread, ChannelType.PublicThread, ChannelType.PrivateThread)
			.setPlaceholder(`Select the ${title} channels`);
	}

	protected updateElement(element: ChannelSelectMenuBuilder) {
		element.setDefaultChannels(this.ref.get());
	}

	protected extractValue(interaction: MessageComponentInteraction): Snowflake[] | null {
		return interaction.isChannelSelectMenu() ? interaction.values : null;
	}

	getHint(): string {
		return `Current channels: ${this.ref.get().map(channelMention).join(", ")}. Select channels above to change value (up to 25)`;
	}
}

export class RoleListSetting extends ListSetting<Snowflake, RoleSelectMenuBuilder> {
	hasAny(member: GuildMember) {
		return member.roles.cache.hasAny(...this.ref.get());
	}

	protected async validate(guild: Guild, id: Snowflake): Promise<string[]> {
		const role = await guild.roles.fetch(id).catch(() => null);
		return role ? [] : [`Role ${id} not found`];
	}

	protected buildElement(title: string) {
		return new RoleSelectMenuBuilder()
			.setMinValues(0)
			.setMaxValues(25)
			.setPlaceholder(`Select the ${title} roles`);
	}

	protected updateElement(element: RoleSelectMenuBuilder) {
		element.setDefaultRoles(this.ref.get());
	}

	protected extractValue(interaction: MessageComponentInteraction): Snowflake[] | null {
		return interaction.isRoleSelectMenu() ? interaction.values : null;
	}

	getHint(): string {
		return `Current roles: ${this.ref.get().map(roleMention).join(", ")}. Select roles above to change value (up to 25)`;
	}
}