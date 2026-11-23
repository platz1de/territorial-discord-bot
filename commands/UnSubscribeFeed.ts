import {ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder, Snowflake} from "discord.js";
import {createErrorEmbed} from "../util/EmbedUtil.js";
import {PointCommand} from "../PointManager.js";
import {ServerContext} from "../util/ServerContext.js";

export default {
	slashData: new SlashCommandBuilder().setName("unsubscribefeed").setDescription("UnSubscribe from a clan win feed")
		.setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
	execute: async (interaction: ChatInputCommandInteraction, context: ServerContext) => {
		if (context.getWebhooks().length === 0) {
			await interaction.editReply(createErrorEmbed(interaction.user, "⚠ You are not subscribed to any feeds!"));
			return;
		}
		let rows = [];
		for (let i = 0; i < context.getWebhooks().length; i += 5) {
			const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
				...context.getWebhooks().slice(i, i + 5).map(webhook => new ButtonBuilder().setStyle(ButtonStyle.Secondary).setCustomId(webhook.clan + " ".repeat(10) + webhook.channel).setLabel(webhook.clan))
			);
			rows.push(row);
		}
		let msg = await interaction.editReply({
			embeds: [
				new EmbedBuilder().setAuthor({name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL()}).setDescription("Please select the feed you want to unsubscribe from").setTimestamp().toJSON()
			],
			components: rows
		}).catch(() => {});
		if (!msg) return;

		if (!interaction.channel) return;
		const collector = interaction.channel.createMessageComponentCollector({time: 120000});
		collector.on("collect", async i => {
			if (!(i instanceof ButtonInteraction) || i.message.id !== msg.id || i.user.id !== interaction.user.id) return;
			await i.deferUpdate();
			const webhook = context.getWebhooks().find((webhook: { clan: string, channel: Snowflake }) => webhook.clan + " ".repeat(10) + webhook.channel === i.customId);
			if (!webhook) return;
			context.removeWebhook(webhook.clan, webhook.url);
			await msg.edit({
				embeds: [
					new EmbedBuilder().setAuthor({name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL()}).setDescription(`Successfully unsubscribed from the clan win feed for \`${webhook.clan}\` in <#${webhook.channel}>!`).setTimestamp().toJSON()
				],
				components: []
			}).catch(() => {});
		});

		collector.on("end", async (collected, reason) => {
			try {
				reason === "time" && await msg.edit({components: []})
			} catch (e) {
			}
		});
	}
} as PointCommand;