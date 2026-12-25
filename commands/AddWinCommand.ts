import {ActionRowBuilder, ButtonBuilder, ButtonStyle, ChatInputCommandInteraction, Colors, Message, MessageEditOptions, MessageFlags, MessageReplyOptions, ModalSubmitInteraction, SlashCommandBuilder, Snowflake, TextInputStyle, User} from "discord.js";
import {requireServerContext} from "../settings/BotSettingProvider.js";
import {ServerContext} from "../settings/ServerContext.js";
import {CommandError} from "../message/CommandError.js";
import {parsePointInput, validatePointInput} from "../util/EmbedUtil.js";
import {InteractableMessage} from "../message/InteractableMessage.js";
import {PointTransaction} from "../util/PointTransaction.js";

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
		const transaction = context.createPointTransaction(points, 1);
		await transaction.apply(user.id);
		if (user.id !== interaction.user.id) {
			context.logAction(interaction.user, `Added ${points} points to ${user}`, Colors.Yellow);
		}
		await showAddWinEmbed(context, interaction.user, points, [user.id], transaction, interaction.editReply.bind(interaction));
	}
};

export async function showAddWinEmbed(context: ServerContext, user: User, points: number, targets: Snowflake[], transaction: PointTransaction, reply: (content: MessageEditOptions & MessageReplyOptions) => Promise<Message>) {
	const message = new InteractableMessage();
	message.limitInteractions(user.id);
	message.addEmbed(transaction.toMessageComponent().addressUser(user).withAuthor(user).setDynamicColor(Colors.Green));

	const editHandler = async (interaction: ModalSubmitInteraction) => {
		const newPoints = parsePointInput(interaction.fields.getTextInputValue("points"));
		await transaction.editPoints(newPoints);
		context.logAction(user, `Edited ${targets.length === 1 ? `<@${targets[0]}>'s` : `<@${user.id}>'s bulk add`} win points by ${newPoints - points} (${points} -> ${newPoints})`, Colors.Yellow);
		await interaction.reply({content: "✅ Points edited", flags: MessageFlags.Ephemeral});
		points = newPoints;
		return true;
	};

	message.addComponent(new ActionRowBuilder<ButtonBuilder>().addComponents(message.createModalButton({style: ButtonStyle.Primary, label: "Edit", emoji: {name: "📝"}}, builder => builder.setTitle("Edit Points").addLabelComponents(
			builder => builder.setLabel("The corrected amount of points").setTextInputComponent(builder => builder.setCustomId("points").setPlaceholder("Points").setValue(points.toString()).setStyle(TextInputStyle.Short).setRequired(true).setMinLength(1).setMaxLength(10))),
		editHandler
	)));

	await message.send(reply);
}