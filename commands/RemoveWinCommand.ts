import {ChatInputCommandInteraction, Colors, SlashCommandBuilder, User} from "discord.js";
import {PointTransaction} from "../util/PointTransaction.js";
import {requireServerContext} from "../settings/BotSettingProvider.js";
import {CommandError} from "../message/CommandError.js";
import {validatePointInput} from "../util/EmbedUtil.js";

export default {
	slashData: new SlashCommandBuilder().setName("removewin").setDescription("Remove win from a member")
		.addIntegerOption(option => option.setName("points").setDescription("The amount of points to remove").setRequired(true))
		.addUserOption(option => option.setName("member").setDescription("The member to remove from")),
	execute: async (interaction: ChatInputCommandInteraction) => {
		const context = requireServerContext(interaction);
		const user: User = interaction.options.getUser("member") || interaction.user;
		const points: number = interaction.options.getInteger("points", true);
		if (user.id !== interaction.user.id && !context.hasModAccess(interaction)) {
			throw new CommandError("❌ You can't remove points from other members!");
		}
		validatePointInput(points);
		const transaction = context.createPointTransaction(-points, -1);
		await transaction.apply(user.id);
		if (user.id !== interaction.user.id) {
			context.logAction(interaction.user, `Removed win of ${points} points from ${user}`, Colors.Yellow);
		}
		await interaction.editReply(buildRemoveWinEmbed(interaction.user, transaction));
	}
};

export function buildRemoveWinEmbed(user: User, transaction: PointTransaction) {
	return {
		embeds: [
			transaction.toMessageComponent().addressUser(user).withAuthor(user).setDynamicColor(Colors.Red)
		]
	};
}