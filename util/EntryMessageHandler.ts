import {client, config} from "../PointManager.js";
import {showAddWinEmbed} from "../commands/AddWinCommand.js";
import {buildRemoveWinEmbed} from "../commands/RemoveWinCommand.js";
import {showProfileEmbed} from "../commands/ProfileCommand.js";
import {buildMultiplierInformation} from "../commands/MultiplierCommand.js";
import {buildLeaderboardPage} from "../commands/LeaderboardCommand.js";
import {ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, Colors, Message, NewsChannel, TextChannel, userMention} from "discord.js";
import {getServerContext} from "../BotSettingProvider.js";
import {buildMessageReplyContext} from "./InteractionContext.js";
import {parsePointInput, POINT_PATTERN} from "./EmbedUtil.js";
import {CommandError} from "../message/CommandError.js";
import {createPointTransaction} from "./PointTransaction.js";

export async function handleMessage(message: Message) {
	let content = message.content;
	if (content.startsWith("<@" + client.user?.id + ">")) content = content.substring((client.user?.id.length || 0) + 3);
	else if (content.startsWith("<@!" + client.user?.id + ">")) content = content.substring((client.user?.id.length || 0) + 4);
	content = content.trim();
	if (content === "") {
		await message.reply("Please use slash commands to interact with me.");
		return;
	}

	let args = content.toLowerCase().split(" ");
	if (args[0] === "internal_send_message" && message.author.id === config.bot_owner) {
		let broadcastMessage = content.substring(22);
		let msg = await message.reply({
			content: "Are you sure you want to send this message?\n\n" + broadcastMessage,
			components: [
				new ActionRowBuilder<ButtonBuilder>().addComponents(
					new ButtonBuilder().setCustomId("internal_send_message").setLabel("Confirm").setStyle(ButtonStyle.Success)
				)
			]
		});
		if (!msg) return;
		const collector = message.channel?.createMessageComponentCollector({time: 60000});
		collector?.on("collect", async i => {
			if (!(i instanceof ButtonInteraction) || i.customId !== "internal_send_message") return;
			if (i.user.id !== message.author.id) return;
			await i.deferUpdate();
			await i.editReply("Message sent!");
			let sent = 0;
			for (const guild of client.guilds.cache.values()) {
				const settings = getServerContext(guild)?.getSettings();
				if (!settings) continue;
				if (!settings.update_channel_id) continue;
				const channel = guild.channels.cache.get(settings.update_channel_id);
				if (!(channel instanceof TextChannel || channel instanceof NewsChannel)) continue;
				await channel.send(broadcastMessage).catch(() => {}).then(() => sent++);
			}
			await msg.edit(`Sent message to ${sent} servers!`);
		});
		return;
	}

	const context = getServerContext(message.guild);
	if (!context) return;

	if (["lb", "leaderboard", "top", "ranking"].includes(args[0])) {
		const duration = args[1] && args[1].slice(-1) === "d" ? Math.max(0, Math.min(parseInt(args[1].slice(0, -1)), 30)) : -1;
		await buildLeaderboardPage(context, message.author, 1, false, duration, buildMessageReplyContext(message));
		return;
	}
	if (["mult", "multi", "multiplier", "boost", "double", "x2"].includes(args[0])) {
		await message.reply(buildMultiplierInformation(context, message.author)).catch(() => {});
		return;
	}

	let users: Set<string> = new Set();
	for (let i = 0; i < args.length; i++) {
		const user = /^<?@?!?(\d{17,20})>?$/.exec(args[i])?.[1];
		if (user) {
			users.add(user);
			args.splice(i, 1);
			i--;
		}
	}

	const ADD_PATTERN = /(a(dd)?|register)(-?(win|points))?|win|points/;
	const REMOVE_PATTERN = /r(emove)?(-?(win|points))?/;
	if (args.length > 0 && (ADD_PATTERN.test(args[0]) || REMOVE_PATTERN.test(args[0]) || POINT_PATTERN.test(args.join(" "))) && !context.getSettings().channel_id.includes(message.channelId)) {
		if (ADD_PATTERN.test(args[0])) args.shift();
		let factor = 1;
		if (REMOVE_PATTERN.test(args[0])) {
			args.shift();
			factor = -1;
		}
		const points = parsePointInput(args.join(" "), true) * factor;
		if (users.size === 0) users.add(message.author.id);

		const firstUser = users.values().next().value;
		if (!firstUser || (users.size === 1 && firstUser !== message.author.id && !context.hasModAccess(message))) {
			throw new CommandError("❌ You can't add points to other members!");
		}
		if (users.size > 1 && !context.hasModAccess(message)) {
			throw new CommandError("❌ You can't add points to multiple members!");
		}
		if (users.size > 20) {
			throw new CommandError("❌ You can't add points to more than 20 members at once!");
		}

		if (points > 0) {
			if (users.size > 1) {
				context.logAction(message.author, `Added ${points} points to ${users.size} members`, Colors.Yellow);
			} else if (firstUser !== message.author.id) {
				context.logAction(message.author, `Added ${points} points to ${userMention(firstUser)}`, Colors.Yellow);
			}
			const transaction = context.createBulkTransaction(points, 1);
			await Promise.all(Array.from(users).map(transaction.apply));
			await showAddWinEmbed(context, message.author, points, Array.from(users), transaction, buildMessageReplyContext(message));
		} else {
			if (users.size > 1) return; // TODO: We currently only allow removing from one member at a time, add support for multiple
			if (firstUser !== message.author.id) {
				context.logAction(message.author, `Removed win of ${-points} points from ${userMention(firstUser)}`, Colors.Yellow);
			}
			const transaction = await createPointTransaction(firstUser, context.guild, context.getActiveMultiplier(), points, -1);
			await message.reply(buildRemoveWinEmbed(message.author, transaction));
		}
		return;
	}

	const firstUser = users.values().next().value;
	if (firstUser) {
		await showProfileEmbed(context, message.author, firstUser, 0, buildMessageReplyContext(message));
		return;
	}

	if (["p", "profile"].includes(args[0])) {
		let user: string = message.author.id;
		if (args.length > 1) {
			let diff = Infinity;
			for (const member of context.guild.members.cache.values()) {
				for (const string of [member.user.tag, member.user.displayName]) {
					if (string.toLowerCase().includes(args[1])) {
						const newDiff = member.displayName.length - args[1].length;
						if (newDiff < diff) {
							user = member.id;
							diff = newDiff;
						}
					}
				}
			}
		}
		await showProfileEmbed(context, message.author, user, 0, buildMessageReplyContext(message));
		return;
	}
}