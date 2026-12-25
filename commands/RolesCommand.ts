import {ChatInputCommandInteraction, SlashCommandBuilder} from "discord.js";
import {requireServerContext} from "../settings/BotSettingProvider.js";

export default {
	slashData: new SlashCommandBuilder().setName("roles").setDescription("See a list off all available role rewards"),
	execute: async (interaction: ChatInputCommandInteraction) => {
		const context = requireServerContext(interaction);
		await context.rewards.showRewardList(interaction.editReply.bind(interaction));
	}
};