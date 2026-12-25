import {ActionRowBuilder, ButtonBuilder, ButtonStyle, ChatInputCommandInteraction, Colors, MessageActionRowComponentBuilder, PermissionFlagsBits, SlashCommandBuilder, TextDisplayBuilder, userMention} from "discord.js";
import {requireServerContext} from "../settings/BotSettingProvider.js";
import {client, getCommandId} from "../PointManager.js";
import {ServerContext} from "../settings/ServerContext.js";
import {SettingContainer} from "../settings/SettingContainer.js";
import {SeparatorSpacingSize} from "discord-api-types/v10";
import {InteractableMessage} from "../message/InteractableMessage.js";

export default {
	slashData: new SlashCommandBuilder().setName("settings").setDescription("Change server settings").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
	execute: async (interaction: ChatInputCommandInteraction) => {
		const context = requireServerContext(interaction);
		await showSettingsEmbed(interaction, context);
	}
};

const pages = [
	{
		title: "General",
		fields: [
			{setting: c => c.clan, title: "🏷️ Clan Tag", description: "The Territorial clan tag this server uses. Required for the full feature set. Input WITHOUT brackets (e.g. `SAMPLE`)."},
			{setting: c => c.modRoles, title: "🛠 Mod Roles", description: "Only members with one of these roles or Administrator permission can edit the points of other members."},
			{setting: c => c.logChannel, title: "📜 Log Channel", description: "All moderation or potentially dangerous actions are logged here. Setting this is strongly recommended."},
			{setting: c => c.updateChannel, title: "📰 Update Channel", description: "When the bot receives important updates, they get posted here. It is recommended to set this to a staff channel."}
		]
	},
	{
		title: "Reward Roles",
		fields: [
			{setting: c => c.rewards, title: "🏆 Reward Roles", description: "Reward roles are given to members once the reach certain configurable point or win milestones."},
			{setting: c => c.rewardMode, title: "🏷️ Reward Mode", description: `Which roles should be given out when members qualify for multiple? Set this to \`all\` to give all roles or \`highest\` to only give the role with the highest requirement.\n Note that changing this will not automatically apply to all members, use </rolerefresh:${getCommandId("rolerefresh")}> to refresh the roles for selected members.`}
		]
	},
	{
		title: "Win Claiming",
		fields: [
			{setting: c => c.winFeed, title: "📝 Win Feed", description: "Won games will be posted here, allows users to claim points by clicking a button."},
			{setting: c => c.claimChannel, title: "📝 Claim Channel", description: "Allows members to claim points for games by selecting a recent game."},
			{setting: c => c.claimChannelDescription, title: "📝 Claim Channel Description", description: "Instruction message that will be posted in the claim channel, you can give Instructions here when they are allowed to claim points. Only has an effect if the claim channel is set."},
			{setting: c => c.factorButtons, title: "🔘 Factor Buttons", description: "Members can choose one of these factors when claiming points, create these to e.g. give x2 points for a solo win. Note that these only affect the points given, requirements are not verified. When no factors are set, one button to claim 100% of the points will be automatically added."}
		]
	},
	{
		title: "Misc",
		fields: [
			// TODO: Move feed setting here
			{setting: _ => null, title: "📋 Clan Feed", description: `Posts a message for your or another clan's wins in a channel. Use </subscribefeed:${getCommandId("subscribefeed")}> & </unsubscribefeed:${getCommandId("unsubscribefeed")}> to manage.`},
			// TODO: Allow to set multiplier here (keep command though)
			{setting: _ => null, title: "🔢 Multiplier", description: `A temporary multiplier to points gained through all methods. Can e.g. be used to reward members playing during a special event. Use </multiplier set:${getCommandId("multiplier")}> & </multiplier clear:${getCommandId("multiplier")}> to manage.`},
			{setting: c => c.entryChannels, title: "💬 Short Command Channels", description: `To allow for simpler point interactions short commands such as "${userMention(client.user!.id)} add 1" can be used, but are limited to the following channels. Leave empty to disable.\n A full list of short commands can be found at </shortcommands:${getCommandId("shortcommands")}>, this setting only affects the add and remove commands.`}
		]
	},
	{
		title: "Role",
		fields: []
	}
] as {title: string, fields: {setting: (c: ServerContext) => SettingContainer<unknown> | null, title: string, description: string}[]}[];

async function showSettingsEmbed(interaction: ChatInputCommandInteraction, context: ServerContext) {
	const message = new InteractableMessage();
	message.limitInteractions(interaction.user.id);
	message.setComponentsV2();
	let update: (page: number) => Promise<boolean>;
	const navigation = pages.map((page, i) => message.createButton({label: page.title}, () => update(i)));

	const refreshButton = message.createButton({style: ButtonStyle.Secondary, label: "Refresh", emoji: {name: "🔄"}}, async () => true);
	message.createToggleableContainer(async builder => {
		const warnings = await getAllWarnings(context);
		if (warnings.length === 0) return false;
		builder.setAccentColor(Colors.Yellow);
		builder.addTextDisplayComponents(new TextDisplayBuilder().setContent("# There are some issues with your settings:\n" + warnings.join("\n")));
		builder.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(refreshButton));
		return true;
	});

	const elementMap: Map<SettingContainer<unknown>, () => ActionRowBuilder<MessageActionRowComponentBuilder>> = new Map();
	update = message.createPaginatedContainer(0, async (builder, page) => {
		// TODO: in V1 we were able to display guild name and icon here, should we still do that; should be doable with the brand-new thumbnail size option
		builder.addTextDisplayComponents(builder => builder.setContent(`## ${pages[page].title} Settings`));
		builder.setAccentColor(Colors.Blurple);
		for (const part of pages[page].fields) {
			const setting = part.setting(context);
			builder.addTextDisplayComponents(b => b.setContent(`### ${part.title}\n${part.description}`));

			// TODO: remove null case
			if (setting) {
				let element = elementMap.get(setting);
				if (!element) {
					element = setting.getElement(part.title, message);
					elementMap.set(setting, element);
				}
				builder.addActionRowComponents(element);

				builder.addTextDisplayComponents(b => b.setContent(`-# ${setting.getHint()}`));
			}
			builder.addSeparatorComponents(b => b.setSpacing(SeparatorSpacingSize.Large));
		}
		builder.addTextDisplayComponents(builder => builder.setContent("-# Use buttons below to navigate"));

		navigation.forEach((button, i) => button.setStyle(i === page ? ButtonStyle.Primary : ButtonStyle.Secondary).setDisabled(i === page));
	});
	message.addComponent(new ActionRowBuilder<ButtonBuilder>().addComponents(...navigation));
	await message.send(interaction.editReply.bind(interaction));
}

async function getAllWarnings(context: ServerContext): Promise<string[]> {
	let promises = pages.flatMap(p => p.fields).map(f =>
		f.setting(context)?.warnings(context.guild).then(d => d.map(w => `${f.title}: ${w}`)) ?? Promise.resolve([])); // TODO: remove null case

	const additionalWarnings: string[] = [];
	if ((context.winFeed.exists() || context.claimChannel.exists()) && !context.clan.get()) {
		additionalWarnings.push("This server doesn't have a clan tag set! Set it in the `General` tab.");
	}
	promises.unshift(Promise.resolve(additionalWarnings));

	return (await Promise.all(promises)).flat();
}