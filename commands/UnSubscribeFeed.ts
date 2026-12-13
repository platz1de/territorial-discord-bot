import {ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder, Snowflake} from "discord.js";
import {requireServerContext, updateSettings} from "../BotSettingProvider.js";
import {unsubscribe} from "../util/GameDataDistributor.js";
import {CommandError} from "../message/CommandError.js";
import {ObjectStorage} from "../util/ObjectStorage.js";

const storage: ObjectStorage<{clan: string, url: string, channel: Snowflake}> = new ObjectStorage(20 * 60 * 1000);

export default {
	slashData: new SlashCommandBuilder().setName("unsubscribefeed").setDescription("UnSubscribe from a clan win feed")
		.setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
	execute: async (interaction: ChatInputCommandInteraction) => {
		const context = requireServerContext(interaction);
		if (context.getSettings().webhooks.length === 0) {
			throw new CommandError("⚠ You are not subscribed to any feeds!");
		}
		let rows = [];
		for (let i = 0; i < context.getSettings().webhooks.length; i += 5) {
			const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
				...context.getSettings().webhooks.slice(i, i + 5).map(webhook => new ButtonBuilder().setStyle(ButtonStyle.Secondary).setCustomId(storage.put(webhook)).setLabel(webhook.clan))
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
			const webhook = storage.get(i.customId);
			if (!webhook) return;
			context.getSettings().webhooks.splice(context.getSettings().webhooks.indexOf(webhook), 1);
			unsubscribe(webhook.clan, webhook.url);
			updateSettings();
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
};