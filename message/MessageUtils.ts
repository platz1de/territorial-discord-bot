import {ActionRowBuilder, ButtonBuilder, ButtonStyle, RepliableInteraction, TextDisplayBuilder} from "discord.js";
import {InteractableMessage} from "./InteractableMessage.js";

export async function requestConfirmation(interaction: RepliableInteraction, content: string): Promise<boolean> {
	return new Promise(resolve => {
		const message = new InteractableMessage();
		message.limitInteractions(interaction.user.id);
		message.addComponent(new TextDisplayBuilder({content}));
		message.addComponent(new ActionRowBuilder<ButtonBuilder>().addComponents(
			message.createButton({style: ButtonStyle.Success, label: "Confirm", emoji: {name: "✔"}}, async () => {
				resolve(true);
				return false;
			}),
			message.createButton({style: ButtonStyle.Danger, label: "Cancel", emoji: {name: "❌"}}, async () => {
				await interaction.editReply({content: "Cancelled", components: []});
				resolve(false);
				return false;
			})
		));
		message.send(interaction.editReply.bind(interaction)).catch(() => {});
	});
}