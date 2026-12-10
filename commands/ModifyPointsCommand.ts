import {ChatInputCommandInteraction, Colors, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder, User} from "discord.js";
import {createPointTransaction} from "../util/PointTransaction.js";
import {requireServerContext} from "../BotSettingProvider.js";
import {CommandError} from "../message/CommandError.js";

export default {
	slashData: new SlashCommandBuilder().setName("modifypoints").setDescription("Modify points of a member")
		.addUserOption(option => option.setName("member").setDescription("The member to modify points from").setRequired(true))
		.addIntegerOption(option => option.setName("type").setDescription("The type of points to modify").setRequired(true).addChoices(
			{name: "Points", value: 0},
			{name: "Wins", value: 1}
		))
		.addIntegerOption(option => option.setName("points").setDescription("The amount of points to modify").setRequired(true))
		.setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),
	execute: async (interaction: ChatInputCommandInteraction) => {
		const context = requireServerContext(interaction);
		const user: User = interaction.options.getUser("member", true);
		let points: number = interaction.options.getInteger("points", true);
		const type: number = interaction.options.getInteger("type", true);
		if (!context.hasModAccess(interaction)) {
			throw new CommandError("❌ You don't have the permission to remove points!");
		}
		if (isNaN(points) || points === 0) {
			throw new CommandError("⚠ You need to specify a valid amount of points!");
		}
		const transaction = await createPointTransaction(user.id, context.guild, null, type === 0 ? points : 0, type === 0 ? 0 : points);
		context.logAction(interaction.user, `Modified ${type === 0 ? "points" : "wins"} from ${user} by ${points}`, Colors.Yellow);
		await interaction.editReply({embeds: [new EmbedBuilder().setAuthor({name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL()}).setDescription(transaction.toMessageComponent().toString()).setTimestamp().setColor(Colors.Yellow).toJSON()]});
	}
};