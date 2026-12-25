import {ActionRowBuilder, ButtonBuilder, ButtonStyle, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder} from "discord.js";
import {requireServerContext} from "../settings/BotSettingProvider.js";
import {CommandError} from "../message/CommandError.js";
import {InteractableMessage} from "../message/InteractableMessage.js";

export default {
	slashData: new SlashCommandBuilder().setName("unsubscribefeed").setDescription("UnSubscribe from a clan win feed")
		.setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
	execute: async (interaction: ChatInputCommandInteraction) => {
		const context = requireServerContext(interaction);
		if (context.getWebhooks().length === 0) {
			throw new CommandError("⚠ You are not subscribed to any feeds!");
		}

		const message = new InteractableMessage();
		message.limitInteractions(interaction.user.id);
		const embed = new EmbedBuilder().setAuthor({name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL()}).setDescription("Please select the feed you want to unsubscribe from").setTimestamp();
		message.addEmbed(embed);
		for (let i = 0; i < context.getWebhooks().length; i += 5) {
			const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
				...context.getWebhooks().slice(i, i + 5).map(webhook =>
					message.createButton({style: ButtonStyle.Secondary, label: webhook.clan}, async () => {
						context.removeWebhook(webhook.clan, webhook.url);
						embed.setDescription(`Successfully unsubscribed from the clan win feed for \`${webhook.clan}\` in <#${webhook.channel}>!`).setTimestamp();
						return true;
					})
				));
			message.addComponent(row);
		}
		await message.send(interaction.editReply.bind(interaction));
	}
};