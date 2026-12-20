import {ActionRowBuilder, BaseMessageOptions, ButtonBuilder, ButtonStyle, ChatInputCommandInteraction, Colors, EmbedAuthorData, Message, SlashCommandBuilder, Snowflake, User} from "discord.js";
import {client} from "../PointManager.js";
import {format} from "../util/EmbedUtil.js";
import {renderDualChart} from "../util/GraphRenderer.js";
import {ServerContext} from "../util/ServerContext.js";
import {db} from "../db/DataBaseManager.js";
import {requireServerContext} from "../BotSettingProvider.js";
import {InteractableMessage} from "../message/InteractableMessage.js";

export default {
	slashData: new SlashCommandBuilder().setName("profile").setDescription("See a member's profile")
		.addUserOption(option => option.setName("member").setDescription("The member to view")),
	execute: async (interaction: ChatInputCommandInteraction) => {
		const user: User = interaction.options.getUser("member") || interaction.user;
		await showProfileEmbed(requireServerContext(interaction), interaction.user, user.id, interaction.editReply.bind(interaction));
	}
};

export async function showProfileEmbed(context: ServerContext, user: User, target: Snowflake, reply: (content: BaseMessageOptions) => Promise<Message>) {
	let author: EmbedAuthorData;
	try {
		const targetUser = await client.users.fetch(target);
		author = {name: targetUser.tag, iconURL: targetUser.displayAvatarURL()};
	} catch (e) {
		author = {name: target};
	}

	const message = new InteractableMessage();
	message.limitInteractions(user.id);
	let update: (page: number) => Promise<boolean>;
	const profile = message.createButton({style: ButtonStyle.Primary, emoji: {name: "👤"}}, () => update(0));
	const progress = message.createButton({style: ButtonStyle.Primary, emoji: {name: "🚀"}}, () => update(1));
	const chart = message.createButton({style: ButtonStyle.Primary, emoji: {name: "📊"}}, () => update(2));
	update = message.createPaginatedEmbed(async (builder, page) => {
		builder.setAuthor(author);
		builder.setTimestamp();
		builder.setColor(Colors.Green);
		builder.setFields();
		builder.setImage(null);
		builder.setDescription(null);
		switch (page) {
			case 0:
				const global = db.total.get({guild: context.guild.id, member: target});
				const globalRank = db.total.rank({guild: context.guild.id, member: target});
				const daily = db.daily.get({guild: context.guild.id, member: target, duration: 14});
				const dailyRank = db.daily.rank({guild: context.guild.id, member: target, duration: 14});
				builder.setFields(
					{name: "Lifetime", value: `Points: ${format(global.points)} (#${globalRank.points + 1})\nWins: ${format(global.wins)} (#${globalRank.wins + 1})`, inline: true},
					{name: "Last 14 Days", value: `Points: ${format(daily.points)} (#${dailyRank.points + 1})\nWins: ${format(daily.wins)} (#${dailyRank.wins + 1})`, inline: true}
				);
				break;
			case 1:
				const next: {role: Snowflake, has: number, needs: number}[] = context.rewards.getProgress(target);
				builder.setFields(
					next.length > 0 ? {name: "Next Reward", value: next.map(r => `<@&${r.role}>\n[${'🟦'.repeat(Math.floor(r.has / r.needs * 10))}${'⬜'.repeat(10 - Math.floor(r.has / r.needs * 10))}] ${r.has}/${r.needs} (${Math.floor(r.has / r.needs * 100)}%)`).join("\n\n")}
						: {name: "All done", value: "You already have all the rewards, good job!"}
				);
				break;
			case 2:
				try {
					const buffer = await renderDualChart(db.daily.history({guild: context.guild.id, member: target, duration: 30}), 30);
					builder.setImage(message.addAttachment(buffer, "chart.png"));
				} catch (e) {
					builder.setDescription("Failed to generate chart, please try again");
					console.error(e);
				}
				break;
		}
		profile.setDisabled(page === 0);
		progress.setDisabled(page === 1);
		chart.setDisabled(page === 2);
	});
	message.addComponent(new ActionRowBuilder<ButtonBuilder>().addComponents(profile, progress, chart));
	await update(0);
	await message.send(reply);
}