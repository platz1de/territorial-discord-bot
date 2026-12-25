import {ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder} from "discord.js";
import {Reward} from "../settings/RewardManager.js";
import {requireServerContext} from "../settings/BotSettingProvider.js";
import {CommandError} from "../message/CommandError.js";

export default {
	slashData: new SlashCommandBuilder().setName("rolerefresh").setDescription("Refresh the role rewards")
		.addUserOption(option => option.setName("member").setDescription("The member to refresh roles from").setRequired(true))
		.setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),
	execute: async (interaction: ChatInputCommandInteraction) => {
		const context = requireServerContext(interaction);
		const user = interaction.options.getUser("member", true);
		const member = await context.guild.members.fetch(user.id).catch(() => null);
		if (!member) {
			throw new CommandError("❌ Failed to find the requested member!");
		}
		const eligible: Reward[] = await context.rewards.calculateEligibleRoles(user.id);
		if (context.rewardMode.is("highest")) {
			const filtered = context.rewards.filterByHierarchy(eligible);
			if (filtered.length > 0) {
				const eligibleRoles = eligible.map(r => r.role_id);
				let newRoles = filtered.map(r => r.role_id);
				for (const role of member.roles.cache.values()) {
					if (!newRoles.includes(role.id) && !eligibleRoles.includes(role.id)) {
						newRoles.push(role.id);
					}
				}
				member.roles.set(newRoles, "Refreshed roles").catch(console.error);
			}
		} else {
			member.roles.add(eligible.map(r => r.role_id), "Refreshed roles").catch(console.error);
		}
		await interaction.editReply("Roles refreshed");
	}
};