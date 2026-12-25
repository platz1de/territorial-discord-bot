import {ActionRowBuilder, Colors, EmbedBuilder, Interaction, Message, MessageFlags, Snowflake, StringSelectMenuBuilder, TextChannel} from "discord.js";
import {client} from "../PointManager.js";
import {getCacheForClan} from "./GameDataDistributor.js";
import {ServerContext} from "../settings/ServerContext.js";
import {getServerContext} from "../settings/BotSettingProvider.js";
import {ObjectStorage} from "./ObjectStorage.js";
import {ClanGame} from "./ClanGame.js";

const guilds: Map<Snowflake, ObjectStorage<{name: string, factor: number}>> = new Map();
const storage = new ObjectStorage<{game: ClanGame, factor: {name: string, factor: number}}>(20 * 60 * 1000);

export async function getOrSendMessage(context: ServerContext) {
	const channel = await context.claimChannel.fetch();
	if (!channel) return;
	const history = await channel.messages.fetch({limit: 100});
	let message: Message | undefined;
	for (const msg of history.values()) {
		if (msg.author.id === client.user?.id && msg.embeds.length > 0 && msg.embeds[0].title === "Claim Win") {
			message = msg;
			break;
		}
	}

	const guildStorage = new ObjectStorage<{name: string, factor: number}>();
	guilds.set(context.guild.id, guildStorage);
	let content = {
		embeds: [
			new EmbedBuilder().setTitle("Claim Win").setDescription(context.claimChannelDescription.get()).setColor(Colors.Blue).setFooter({text: "Click the button below to claim your win"}).toJSON()
		],
		components: [context.factorButtons.buildButtons(factor => guildStorage.put(factor))]
	};
	if (!message) {
		try {
			message = await channel.send(content);
			if (!message) return;
		} catch (e) {
			return;
		}
	} else {
		message.edit(content).catch(() => {});
	}
}

export async function handleChannelInteraction(interaction: Interaction) {
	const context = getServerContext(interaction.guild);
	if (!context) return;

	if (interaction.isButton()) {
		const factor = guilds.get(context.guild.id)?.get(interaction.customId);
		if (!factor) return;
		let clan = context.clan.get();
		if (!clan) {
			interaction.reply({
				embeds: [
					new EmbedBuilder().setAuthor({name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL()}).setDescription("This server does not have a clan tag set!").setColor(Colors.Red).setTimestamp().toJSON()
				],
				flags: MessageFlags.Ephemeral
			}).catch(() => {});
			return;
		}
		let choices = getCacheForClan(clan);
		if (choices.length === 0) {
			interaction.reply({
				embeds: [
					new EmbedBuilder().setAuthor({name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL()}).setDescription("There were no games won recently!").setColor(Colors.Red).setTimestamp().toJSON()
				],
				flags: MessageFlags.Ephemeral
			}).catch(() => {});
			return;
		}
		const options = choices.map(game => ({
			label: `${game.contest ? "Contest" : "Clan game"} with ${game.playerCount} players on ${game.map}`,
			value: storage.put({game, factor})
		}));
		interaction.reply({
			embeds: [
				new EmbedBuilder().setAuthor({name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL()}).setDescription("Please select a game to claim the win for!").setColor(Colors.Blue).setTimestamp().toJSON()
			],
			components: [
				new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
					new StringSelectMenuBuilder().setCustomId("claim_channel").setPlaceholder("Select a game").addOptions(options)
				)
			],
			flags: MessageFlags.Ephemeral
		}).catch(() => {});
	} else if (interaction.isStringSelectMenu() && interaction.customId === "claim_channel") {
		const data = storage.get(interaction.values[0]);
		if (!data) return;

		const points = data.game.playerCount * (data.game.contest ? 2 : 1);
		const transaction = context.createPointTransaction(points, 1);
		await transaction.apply(interaction.user.id, data.factor);
		interaction.reply({
			embeds: [
				transaction.toMessageComponent(interaction.user.id).addressUser(interaction.user).withAuthor(interaction.user).setDynamicColor(Colors.Green)
			],
			flags: MessageFlags.Ephemeral
		}).catch(() => {});
		// TODO: make this channel configurable
		const id = context.entryChannels.first();
		let channel = id ? client.channels.cache.get(id) : null;
		if (channel && channel instanceof TextChannel) {
			channel.send({
				embeds: [
					transaction.toMessageComponent(interaction.user.id).withAuthor(interaction.user).setColor(Colors.Green).setFooter({text: "Action was taken after button press"})
				]
			}).catch(() => {});
		}
	}
}