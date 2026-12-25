import {APIButtonComponentBase, AttachmentBuilder, BufferResolvable, ButtonBuilder, ButtonStyle, ContainerBuilder, EmbedBuilder, Message, MessageActionRowComponentBuilder, MessageComponentInteraction, MessageEditOptions, MessageFlags, MessageReplyOptions, ModalBuilder, ModalSubmitInteraction, Snowflake} from "discord.js";
import {safeUserInteraction} from "./CommandError.js";
import {ObjectStorage} from "../util/ObjectStorage.js";
import {JSONEncodable} from "@discordjs/util";
import {APIMessageTopLevelComponent} from "discord-api-types/v10";
import {EmbedComponent} from "./EmbedComponent.js";

export class InteractableMessage {
	private readonly embeds: (() => Promise<EmbedComponent | EmbedBuilder | null>)[] = [];
	private readonly components: (() => Promise<JSONEncodable<APIMessageTopLevelComponent> | null>)[] = [];
	private readonly files: Map<string, AttachmentBuilder> = new Map();
	private flags: number = 0;
	private readonly storage: ObjectStorage<(interaction: MessageComponentInteraction) => Promise<boolean>> = new ObjectStorage();
	private readonly interactiveComponents: MessageActionRowComponentBuilder[] = [];
	private user: Snowflake | null = null;

	createModalButton(options: Partial<APIButtonComponentBase<ButtonStyle>>, modalBuilder: (builder: ModalBuilder) => ModalBuilder, handler: (interaction: ModalSubmitInteraction) => Promise<boolean>) {
		return this.createButton(options, async interaction => {
			const modal = modalBuilder(new ModalBuilder());
			await interaction.showModal(modal.setCustomId(interaction.id)).catch(() => {});
			const data = await interaction.awaitModalSubmit({time: 15 * 60 * 1000, filter: i => i.customId === interaction.id && i.user.id === interaction.user.id}).catch(() => {});
			const ret = data ? await safeUserInteraction(data, handler) ?? false : false;
			if (data && !data.replied) await data.deferUpdate().catch(() => {}); // TODO: remove
			return ret;
		});
	}

	createButton(options: Partial<APIButtonComponentBase<ButtonStyle>>, handler: (interaction: MessageComponentInteraction) => Promise<boolean>) {
		const button = new ButtonBuilder(options).setCustomId(this.storage.put(handler));
		this.interactiveComponents.push(button);
		return button;
	}

	addInteractiveComponent<T extends MessageActionRowComponentBuilder>(component: T, handler: (interaction: MessageComponentInteraction) => Promise<boolean>): T {
		component.setCustomId(this.storage.put(handler));
		this.interactiveComponents.push(component);
		return component;
	}

	// TODO: Fully switch to components v2
	createPaginatedEmbed<T>(page: T, builder: (builder: EmbedBuilder, page: T) => Promise<void>): (page: T) => Promise<boolean> {
		this.embeds.push(async () => {
			const embed = new EmbedBuilder();
			await builder(embed, page);
			return embed;
		});
		return async newPage => {
			page = newPage;
			return true;
		}
	}

	createToggleableContainer(builder: (builder: ContainerBuilder) => Promise<boolean>) {
		this.components.push(async () => {
			const container = new ContainerBuilder();
			return await builder(container) ? container : null;
		});
	}

	createPaginatedContainer<T>(page: T, builder: (builder: ContainerBuilder, page: T) => Promise<void>): (page: T) => Promise<boolean> {
		this.components.push(async () => {
			const container = new ContainerBuilder();
			await builder(container, page);
			return container;
		});
		return async newPage => {
			page = newPage;
			return true;
		}
	}

	limitInteractions(user: Snowflake) {
		this.user = user;
	}

	setComponentsV2() {
		this.flags |= MessageFlags.IsComponentsV2;
	}

	addComponent(component: JSONEncodable<APIMessageTopLevelComponent>) {
		this.components.push(async () => component);
	}

	addEmbed(embed: EmbedComponent | EmbedBuilder) {
		this.embeds.push(async () => embed);
	}

	addAttachment(file: BufferResolvable, name: string) {
		if (this.files.has(name)) this.files.get(name)?.setFile(file);
		else this.files.set(name, new AttachmentBuilder(file, {name}));
		return `attachment://${name}`;
	}

	async send(reply: (content: MessageEditOptions & MessageReplyOptions) => Promise<Message>) {
		const message = await reply(await this.buildMessage());

		if (this.interactiveComponents.length === 0) return;

		const collector = message.createMessageComponentCollector({idle: 2 * 60 * 1000});

		collector.on("collect", async interaction => {
			if (this.user && interaction.user.id !== this.user) {
				await interaction.deferUpdate().catch(() => {});
				return;
			}

			const handler = this.storage.get(interaction.customId);
			if (!handler) return;

			// TODO: Make sure error notifications are ephemeral
			const update = await safeUserInteraction(interaction, handler);
			if (update) await message.edit(await this.buildMessage()).catch(() => {});
			if (!interaction.replied) await interaction.deferUpdate().catch(() => {});
		});

		collector.on("end", async () => {
			const message = await this.buildMessage();
			this.interactiveComponents.forEach(component => component.setDisabled(true));
			await reply(message).catch(() => {});
		});
	}

	private async buildMessage(): Promise<MessageEditOptions & MessageReplyOptions> {
		return {
			embeds: (await Promise.all(this.embeds.map(f => f()))).filter(v => v) as (EmbedComponent | EmbedBuilder)[],
			components: (await Promise.all(this.components.map(f => f()))).filter(v => v) as JSONEncodable<APIMessageTopLevelComponent>[],
			files: Array.from(this.files.values()),
			flags: this.flags
		};
	}
}