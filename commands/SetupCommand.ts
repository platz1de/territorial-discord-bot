import {ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder} from "discord.js";
import {startDialog} from "../util/SetupDialogUtil.js";
import {getServerContext} from "../settings/BotSettingProvider.js";
import {CommandError} from "../message/CommandError.js";

export default {
	slashData: new SlashCommandBuilder().setName("setup").setDescription("Start the setup assistant")
		.setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
	execute: async (interaction: ChatInputCommandInteraction) => {
		if (getServerContext(interaction.guild)) {
			throw new CommandError("This server has already been set up!");
		}
		startDialog(interaction);
	}
};