import {ActionRowBuilder, APIButtonComponentBase, AttachmentBuilder, BaseMessageOptions, BufferResolvable, ButtonBuilder, ButtonStyle, EmbedBuilder, Message, MessageActionRowComponentBuilder, MessageComponentInteraction, ModalBuilder, ModalSubmitInteraction, Snowflake} from "discord.js";
import {safeUserInteraction} from "./CommandError.js";
import {ObjectStorage} from "../util/ObjectStorage.js";
import {JSONEncodable} from "@discordjs/util";
import {APIMessageTopLevelComponent} from "discord-api-types/v10";
import {EmbedComponent} from "./EmbedComponent.js";

export class InteractableMessage {
	private readonly embeds: (EmbedComponent | EmbedBuilder)[] = [];
	private readonly components: JSONEncodable<APIMessageTopLevelComponent>[] = [];
	private readonly files: Map<string, AttachmentBuilder> = new Map();
	private readonly storage: ObjectStorage<(interaction: MessageComponentInteraction) => Promise<boolean>> = new ObjectStorage();
	private readonly interactiveComponents: MessageActionRowComponentBuilder[] = [];
	private user: Snowflake | null = null;

	createModalButton(options: Partial<APIButtonComponentBase<ButtonStyle>>, modal: (builder: ModalBuilder) => ModalBuilder, handler: (interaction: ModalSubmitInteraction) => Promise<boolean>) {
		return new ActionRowBuilder<ButtonBuilder>().addComponents(this.createButton(options, interaction =>
			showModal(interaction, modal(new ModalBuilder()), handler)));
	}

	createButton(options: Partial<APIButtonComponentBase<ButtonStyle>>, handler: (interaction: MessageComponentInteraction) => Promise<boolean>) {
		const button = new ButtonBuilder(options).setCustomId(this.storage.put(handler));
		this.interactiveComponents.push(button);
		return button;
	}

	createPaginatedEmbed<T>(builder: (builder: EmbedBuilder, page: T) => Promise<void>): (page: T) => Promise<boolean> {
		const embed = new EmbedBuilder();
		this.addEmbed(embed);
		let current: T | null = null;
		return async page => {
			if (current === page) return false;
			current = page;
			await builder(embed, page);
			return true;
		}
	}

	limitInteractions(user: Snowflake) {
		this.user = user;
	}

	addComponent(component: JSONEncodable<APIMessageTopLevelComponent>) {
		this.components.push(component);
	}

	addEmbed(embed: EmbedComponent | EmbedBuilder) {
		this.embeds.push(embed);
	}

	addAttachment(file: BufferResolvable, name: string) {
		if (this.files.has(name)) this.files.get(name)?.setFile(file);
		else this.files.set(name, new AttachmentBuilder(file, {name}));
		return `attachment://${name}`;
	}

	async send(reply: (content: BaseMessageOptions) => Promise<Message>) {
		const message = await reply(this.buildMessage());

		if (this.interactiveComponents.length === 0) return;

		const collector = message.createMessageComponentCollector({idle: 2 * 60 * 1000});

		collector.on("collect", async interaction => {
			if (this.user && interaction.user.id !== this.user) {
				await interaction.deferUpdate().catch(() => {});
				return;
			}

			const handler = this.storage.get(interaction.customId);
			if (!handler) return;

			const update = await safeUserInteraction(interaction, handler);
			if (update) await message.edit(this.buildMessage()).catch(() => {});
			if (!interaction.replied) await interaction.deferUpdate().catch(() => {});
		});

		collector.on("end", async () => {
			this.interactiveComponents.forEach(component => component.setDisabled(true));
			await reply(this.buildMessage()).catch(() => {});
		});
	}

	private buildMessage(): BaseMessageOptions {
		return {embeds: this.embeds, components: this.components, files: Array.from(this.files.values())};
	}
}

async function showModal(interaction: MessageComponentInteraction, modal: ModalBuilder, handler: (interaction: ModalSubmitInteraction) => Promise<boolean>): Promise<boolean> {
	await interaction.showModal(modal.setCustomId(interaction.id)).catch(() => {});
	const data = await interaction.awaitModalSubmit({time: 15 * 60 * 1000, filter: i => i.customId === interaction.id && i.user.id === interaction.user.id}).catch(() => {});
	if (!data) return false;
	return await safeUserInteraction(data, handler) ?? false;
}