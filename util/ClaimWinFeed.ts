import {ActionRowBuilder, ButtonBuilder, ButtonStyle, Colors, EmbedBuilder, GuildMember, Interaction, MessageFlags, NewsChannel, TextChannel} from "discord.js";
import {client} from "../PointManager.js";
import {getGuildsForClan, getServerContext} from "../BotSettingProvider.js";
import {ClanGame} from "./ClanGame.js";
import {BulkPointTransaction} from "./BulkPointTransaction.js";
import {ObjectStorage} from "./ObjectStorage.js";

const CLAIM_TIME = 5 * 60 * 1000; // 5 minutes
const storage = new ObjectStorage<ClaimWinFeedData>(CLAIM_TIME);

type ClaimWinFeedData = {
	transaction: BulkPointTransaction,
	original: string,
	factor: {name: string, factor: number}
}

export async function sendToFeed(clan: string, message: string, points: number, gameDetails: ClanGame) {
	for (const guild of getGuildsForClan(clan)) {
		const g = client.guilds.cache.get(guild);
		if (!g) continue;
		const context = getServerContext(g);
		if (!context) continue;
		if (!context.getSettings().win_feed) continue;
		// TODO: Use getWinFeedChannel once we have a proper guild context
		const channel = g.channels.cache.get(context.getSettings().win_feed!);
		if (!channel || !(channel instanceof TextChannel || channel instanceof NewsChannel)) continue;

		const transaction = context.createBulkTransaction(points, 1);
		const buttons = context.getClaimFactors().map(factor => {
			const key = storage.put({factor, transaction, original: message});
			return new ButtonBuilder().setCustomId(key).setLabel(factor.name).setStyle(ButtonStyle.Primary);
		});

		let msg = await channel.send({
			content: message,
			components: [
				new ActionRowBuilder<ButtonBuilder>().addComponents(buttons)
			]
		}).catch(() => {});
		if (msg) setTimeout(() => msg.edit({components: []}).catch(() => {}), CLAIM_TIME);
	}
}

export async function handleFeedInteraction(interaction: Interaction) {
	if (!interaction.isButton() || !(interaction.member instanceof GuildMember)) return;
	const data = storage.get(interaction.customId);
	if (!data) return;
	const context = getServerContext(interaction.guild);
	if (!context) return;

	let factorInt = data.factor.factor;

	// TODO: We should check for the exact factor here (including name)
	if (data.transaction.getAppliedFactor(interaction.user.id) == factorInt) {
		interaction.reply({
			embeds: [
				new EmbedBuilder().setAuthor({name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL()}).setDescription("You have already claimed this win!").setColor(Colors.Red).setTimestamp().toJSON()
			],
			flags: MessageFlags.Ephemeral
		}).catch(() => {});
		return;
	}

	await data.transaction.apply(interaction.member.id, factorInt);
	await interaction.message.edit({content: formatClaimMessage(data.transaction, data.original)});
	interaction.reply({
		embeds: [
			new EmbedBuilder().setAuthor({name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL()}).setDescription(data.transaction.getPart(interaction.user.id)!.toMessageComponent().addressUser(interaction.user.id).toString()).setColor(Colors.Green).setTimestamp().toJSON()
		],
		flags: MessageFlags.Ephemeral
	}).catch(() => {});
}

function formatClaimMessage(transaction: BulkPointTransaction, original: string) {
	if (transaction.isEmpty()) return original;
	return `${original}\n\n**Claimed by:**\n${transaction.toMessageComponent().withShortDescription().withoutRewards().toString()}`
}