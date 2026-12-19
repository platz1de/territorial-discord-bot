import {ActionRowBuilder, APIButtonComponentBase, BaseMessageOptions, ButtonBuilder, ButtonStyle, Message, MessageActionRowComponentBuilder, MessageComponentInteraction, ModalBuilder, ModalSubmitInteraction, Snowflake} from "discord.js";
import {CommandError, safeUserInteraction} from "./CommandError.js";
import {ObjectStorage} from "../util/ObjectStorage.js";
import {JSONEncodable} from "@discordjs/util";
import {APIMessageTopLevelComponent} from "discord-api-types/v10";
import {EmbedComponent} from "./EmbedComponent.js";

export class InteractableMessage {
	private readonly embeds: EmbedComponent[] = [];
	private readonly components: JSONEncodable<APIMessageTopLevelComponent>[] = [];
	private readonly storage: ObjectStorage<(interaction: MessageComponentInteraction) => Promise<boolean>> = new ObjectStorage();
	private readonly interactiveComponents: MessageActionRowComponentBuilder[] = [];
	private user: Snowflake | null = null;

	createModalButton(options: Partial<APIButtonComponentBase<ButtonStyle>>, modal: (builder: ModalBuilder) => ModalBuilder, handler: (interaction: ModalSubmitInteraction) => Promise<boolean>) {
		const id = this.storage.put(interaction =>
			showModal(interaction, modal(new ModalBuilder()), handler));

		const button = new ButtonBuilder(options).setCustomId(id);

		this.interactiveComponents.push(button);
		return new ActionRowBuilder<ButtonBuilder>().addComponents(button);
	}

	limitInteractions(user: Snowflake) {
		this.user = user;
	}

	addComponent(component: JSONEncodable<APIMessageTopLevelComponent>) {
		this.components.push(component);
	}

	addEmbed(embed: EmbedComponent) {
		this.embeds.push(embed);
	}

	async send(reply: (content: BaseMessageOptions) => Promise<Message>) {
		const message = await reply(this.buildMessage());

		if (this.interactiveComponents.length === 0) return;

		const collector = message.createMessageComponentCollector({idle: 2 * 60 * 1000});

		collector.on("collect", interaction => {
			if (this.user && interaction.user.id !== this.user) {
				interaction.deferReply().catch(() => {});
				return;
			}

			this.storage.get(interaction.customId)?.(interaction)
				.then(update => {
					if (update) interaction.editReply(this.buildMessage()).catch(() => {})
				}).catch(error => {
				if (error instanceof CommandError) {
					interaction.reply(error.buildReply(interaction.user)).catch(() => {});
					return;
				}
				console.error(error);
				interaction.reply({content: "An internal error occurred!"}).catch(() => {});
			});
		});

		collector.on("end", async () => {
			this.interactiveComponents.forEach(component => component.setDisabled(true));
			await reply(this.buildMessage()).catch(() => {});
		});
	}

	private buildMessage(): BaseMessageOptions {
		return {embeds: this.embeds, components: this.components};
	}
}

async function showModal(interaction: MessageComponentInteraction, modal: ModalBuilder, handler: (interaction: ModalSubmitInteraction) => Promise<boolean>): Promise<boolean> {
	await interaction.showModal(modal.setCustomId(interaction.id)).catch(() => {});
	const data = await interaction.awaitModalSubmit({time: 15 * 60 * 1000, filter: i => i.customId === interaction.id && i.user.id === interaction.user.id}).catch(() => {});
	if (!data) return false;
	return await safeUserInteraction(data, handler, true) ?? false;
}