import {ActionRowBuilder, ButtonBuilder, ButtonStyle, ChatInputCommandInteraction, Colors, Message, MessageEditOptions, MessageReplyOptions, SlashCommandBuilder, User} from "discord.js";
import {format} from "../util/EmbedUtil.js";
import {ServerContext} from "../settings/ServerContext.js";
import {db} from "../db/DataBaseManager.js";
import {requireServerContext} from "../settings/BotSettingProvider.js";
import {InteractableMessage} from "../message/InteractableMessage.js";

export default {
	slashData: new SlashCommandBuilder().setName("leaderboard").setDescription("Show the leaderboard")
		.addIntegerOption(option => option.setName("page").setDescription("The page to view"))
		.addIntegerOption(option => option.setName("type").setDescription("Type of leaderboard").addChoices({name: "Points", value: 0}, {name: "Wins", value: 1}))
		.addIntegerOption(option => option.setName("duration").setDescription("The duration to view")),
	execute: async (interaction: ChatInputCommandInteraction) => {
		let page: number = interaction.options.getInteger("page") || 1;
		const type: number = interaction.options.getInteger("type") || 0;
		const duration: number = interaction.options.getInteger("duration") === null ? -1 : Math.max(0, Math.min(interaction.options.getInteger("duration") || 7, 30));
		await buildLeaderboardPage(requireServerContext(interaction), interaction.user, page, type === 1, duration, interaction.editReply.bind(interaction));
	}
};

export async function buildLeaderboardPage(context: ServerContext, user: User, page: number, wins: boolean, duration: number, reply: (content: MessageEditOptions & MessageReplyOptions) => Promise<Message>) {
	if (isNaN(duration)) duration = 7;
	const provider = duration === -1 ? db.total : db.daily;
	let start = new Date(), end = new Date();
	if (duration !== -1) {
		start.setUTCHours(0, 0, 0, 0);
		start.setDate(start.getDate() - duration);
	}

	const message = new InteractableMessage();
	let update: (page: {page: number, wins: boolean}) => Promise<boolean>;
	const previous = message.createButton({style: ButtonStyle.Primary, emoji: {name: "⬅"}}, () => update({page: page - 1, wins}));
	const next = message.createButton({style: ButtonStyle.Primary, emoji: {name: "➡"}}, () => update({page: page + 1, wins}));
	const mode = message.createButton({style: ButtonStyle.Secondary}, () => update({page, wins: !wins}));

	message.limitInteractions(user.id);
	update = message.createPaginatedEmbed<{page: number, wins: boolean}>({page,  wins}, async (builder, newOptions) => {
		page = newOptions.page;
		wins = newOptions.wins;

		const max: number = Math.ceil((provider.entryCount({guild: context.guild.id, duration})) / 10);
		page = Math.max(1, Math.min(page, max));
		const leaderboard = wins ? provider.leaderboard.wins({guild: context.guild.id, page, duration}) : provider.leaderboard.points({guild: context.guild.id, page, duration});

		builder.setColor(Colors.Blurple);
		builder.setAuthor({name: `Leaderboard ${duration === -1 ? `of ${context.guild.name}` : `for last ${duration} days`}`, iconURL: context.guild.iconURL() || undefined});
		builder.setDescription(`${duration !== -1 ? `<t:${Math.floor(start.getTime() / 1000)}:F> - <t:${Math.floor(end.getTime() / 1000)}:F>\n` : ``}Showing ${wins ? "wins 🏅" : "points 🏆"}\n⠀\n` + leaderboard.map((entry: any, index: number) => `${(page - 1) * 10 + index + 1}. <@${entry.member}> • ${format(entry.value)}`).join("\n"));
		builder.setFooter({text: `Page ${page}/${max}`});

		previous.setDisabled(page === 1);
		next.setDisabled(page === max);
		mode.setEmoji(wins ? "🏅" : "🏆");
	});
	message.addComponent(new ActionRowBuilder<ButtonBuilder>().addComponents(previous, mode, next));

	await message.send(reply);
}