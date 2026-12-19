import {BaseMessageOptions, Message, MessageFlags, RepliableInteraction, User} from "discord.js";
import {createErrorEmbed} from "../util/EmbedUtil.js";

export class CommandError extends Error {
	buildReply(user: User): BaseMessageOptions {
		return createErrorEmbed(user, this.message);
	}
}

export async function safeUserInteraction<T extends RepliableInteraction, R>(interaction: T, handler: (interaction: T) => Promise<R>, ephemeral: boolean = false): Promise<R | void> {
	try {
		await interaction.deferReply(ephemeral ? {flags: MessageFlags.Ephemeral} : undefined);
		return await handler(interaction);
	} catch (error) {
		if (error instanceof CommandError) {
			await interaction.editReply(error.buildReply(interaction.user));
			return;
		}
		console.error(error);
		await interaction.editReply({content: "An internal error occurred!"}).catch(console.error);
	}
}

// TODO: replace this when we have a better way to handle messages
export async function safeMessageInteraction(message: Message, handler: (message: Message) => Promise<void>) {
	try {
		await handler(message);
	} catch (error) {
		if (error instanceof CommandError) {
			await message.reply(error.buildReply(message.author));
			return;
		}
		console.error(error);
		await message.reply({content: "An internal error occurred!"}).catch(console.error);
	}
}