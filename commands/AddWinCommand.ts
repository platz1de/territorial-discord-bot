import {ActionRowBuilder, BaseMessageOptions, ButtonBuilder, ButtonInteraction, ButtonStyle, ChatInputCommandInteraction, Colors, GuildMember, Message, ModalBuilder, SlashCommandBuilder, Snowflake, TextInputBuilder, TextInputStyle, User} from "discord.js";
import {requireServerContext} from "../BotSettingProvider.js";
import {BulkPointTransaction} from "../util/BulkPointTransaction.js";
import {ServerContext} from "../util/ServerContext.js";
import {CommandError, safeUserInteraction} from "../message/CommandError.js";
import {parsePointInput, validatePointInput} from "../util/EmbedUtil.js";

export default {
	slashData: new SlashCommandBuilder().setName("addwin").setDescription("Add win to a member")
		.addIntegerOption(option => option.setName("points").setDescription("The amount of points to add").setRequired(true))
		.addUserOption(option => option.setName("member").setDescription("The member to add points to")),
	execute: async (interaction: ChatInputCommandInteraction) => {
		const context = requireServerContext(interaction);
		const user: User = interaction.options.getUser("member") || interaction.user;
		const points: number = interaction.options.getInteger("points", true);
		if (user.id !== interaction.user.id && !context.hasModAccess(interaction)) {
			throw new CommandError("❌ You can't add points to other members!");
		}
		validatePointInput(points);
		const transaction = context.createBulkTransaction(points, 1);
		await transaction.apply(user.id);
		if (user.id !== interaction.user.id) {
			context.logAction(interaction.user, `Added ${points} points to ${user}`, Colors.Yellow);
		}
		await showAddWinEmbed(context, interaction.user, points, [user.id], transaction, interaction.editReply);
	}
};

export async function showAddWinEmbed(context: ServerContext, user: User, points: number, targets: Snowflake[], transaction: BulkPointTransaction, reply: (content: BaseMessageOptions) => Promise<Message>) {
	const msg = await reply({
		embeds: [
			transaction.toMessageComponent().buildEmbed(user, Colors.Green)
		],
		components: [
			new ActionRowBuilder<ButtonBuilder>().addComponents(
				new ButtonBuilder().setStyle(ButtonStyle.Primary).setLabel("Edit 📝").setCustomId("edit")
			)
		]
	});

	if (!msg.channel) return;
	const collector = msg.channel.createMessageComponentCollector({time: 120000});
	collector.on("collect", async i => {
		if (!(i instanceof ButtonInteraction) || i.message.id !== msg.id || i.user.id !== user.id || i.customId !== "edit") return;
		await i.showModal(new ModalBuilder().setTitle("Edit Points").setCustomId("edit").addComponents(
			new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setLabel("The corrected amount of points").setCustomId("points").setPlaceholder("Points").setValue(points.toString()).setStyle(TextInputStyle.Short).setRequired(true).setMinLength(1).setMaxLength(10))
		));

		await i.awaitModalSubmit({time: 120000}).then(async i2 => {
			if (!(i2.member instanceof GuildMember)) return;
			if (i2.customId !== "edit" || i2.message?.id !== i.message.id || i2.user.id !== i.user.id) return;
			await safeUserInteraction(i2, async i3 => {
				const newPoints = parsePointInput(i2.fields.getTextInputValue("points"))
				await transaction.editPoints(newPoints);
				context.logAction(user, `Edited ${targets.length === 1 ? `<@${targets[0]}>'s` : `<@${user.id}>'s bulk add`} win points by ${newPoints - points} (${points} -> ${newPoints})`, Colors.Yellow);
				collector.stop();
				await showAddWinEmbed(context, user, newPoints, targets, transaction, reply);
				await i2.editReply({content: "✅ Points edited"});
			}, true);
		}).catch(async () => {
			//Timeout
		});
	});

	collector.on("end", async (collected, reason) => {
		try {
			reason === "time" && await msg.edit({components: []})
		} catch (e) {
		}
	});
}