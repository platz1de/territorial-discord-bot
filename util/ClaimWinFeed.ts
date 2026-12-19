import {ActionRowBuilder, ButtonBuilder, ButtonStyle, Colors, EmbedBuilder, GuildMember, Interaction, MessageFlags, NewsChannel, TextChannel} from "discord.js";
import {getServerContext, getServersForClan} from "../BotSettingProvider.js";
import {ObjectStorage} from "./ObjectStorage.js";
import {PointTransaction} from "./PointTransaction.js";

const CLAIM_TIME = 5 * 60 * 1000; // 5 minutes
const storage = new ObjectStorage<ClaimWinFeedData>(CLAIM_TIME);

type ClaimWinFeedData = {
	transaction: PointTransaction,
	original: string,
	factor: {name: string, factor: number}
}

export async function sendToFeed(clan: string, message: string, points: number) {
	for (const context of getServersForClan(clan)) {
		const channel = await context.getWinFeedChannel();
		if (!channel || !(channel instanceof TextChannel || channel instanceof NewsChannel)) continue;

		const transaction = context.createPointTransaction(points, 1);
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

	if (data.transaction.getPart(interaction.user.id)?.multipliers[0] == data.factor) {
		interaction.reply({
			embeds: [
				new EmbedBuilder().setAuthor({name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL()}).setDescription("You have already claimed this win!").setColor(Colors.Red).setTimestamp().toJSON()
			],
			flags: MessageFlags.Ephemeral
		}).catch(() => {});
		return;
	}

	await data.transaction.apply(interaction.member.id, data.factor);
	await interaction.message.edit({content: formatClaimMessage(data.transaction, data.original)});
	interaction.reply({
		embeds: [
			data.transaction.toMessageComponent(interaction.user.id).addressUser(interaction.user).withAuthor(interaction.user).setDynamicColor(Colors.Green)
		],
		flags: MessageFlags.Ephemeral
	}).catch(() => {});
}

function formatClaimMessage(transaction: PointTransaction, original: string) {
	if (transaction.isEmpty()) return original;
	return `${original}\n\n**Claimed by:**\n${transaction.toMessageComponent().withShortDescription().withoutRewards().toString()}`
}