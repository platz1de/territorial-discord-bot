import {ActionRowBuilder, ButtonBuilder, ButtonStyle, GuildMember, LabelBuilder, StringSelectMenuOptionBuilder, TextInputStyle} from "discord.js";
import {SettingContainer} from "./SettingContainer.js";
import {InteractableMessage} from "../message/InteractableMessage.js";
import {CommandError} from "../message/CommandError.js";

// TODO: Add an emoji and color field; either a label or emoji needs to be set
export class FactorButtonManager extends SettingContainer<{name: string, factor: number}[]> {
	buildButtons(id: (factor: {name: string, factor: number}) => string) {
		let factors = this.ref.get();
		if (factors.length === 0) factors = [{name: "Claim Points", factor: 1}];
		return new ActionRowBuilder<ButtonBuilder>().addComponents(
			factors.map(
				f => new ButtonBuilder().setCustomId(id(f)).setLabel(f.name).setStyle(ButtonStyle.Primary)
			)
		);
	}

	async warnings(): Promise<string[]> {
		return [];
	}

	getElement(_: string, message: InteractableMessage) {
		const addButton = message.createModalButton({style: ButtonStyle.Success, label: "Add Factor", emoji: {name: "➕"}},
			builder => builder.setTitle("Add Claim Factor").addLabelComponents(
				new LabelBuilder({label: "Name", description: "The name of the factor, will be displayed on claim buttons."}).setTextInputComponent(
					builder => builder.setCustomId("name").setPlaceholder("Factor Name").setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(true)
				),
				new LabelBuilder({label: "Factor", description: "The factor to multiply points by (e.g. 0.5 for half points, 2 for double)"}).setTextInputComponent(
					builder => builder.setCustomId("factor").setPlaceholder("Enter the factor").setRequired(true).setMinLength(1)
				)
			),
			async interaction => {
				if (!(interaction.member instanceof GuildMember)) return false;
				const name = interaction.fields.getTextInputValue("name");
				if (name === "") throw new CommandError("Corrupt data received!");

				const factor = parseFloat(interaction.fields.getTextInputValue("factor"));
				if (isNaN(factor) || factor < 0 || factor > 100) throw new CommandError("Invalid amount, must be a number between 0 and 100!");

				const factors = this.ref.get();
				if (factors.length >= 5) throw new CommandError("You can only have up to 5 factor buttons!");

				factors.push({name, factor});
				this.ref.set(factors);

				await interaction.editReply({content: `Added new factor button: ${name} (x${factor})`});
				return true;
			}
		);

		const removeButton = message.createModalButton({style: ButtonStyle.Danger, label: "Remove Factor", emoji: {name: "➖"}},
			builder => builder.setTitle("Remove Claim Factor").addLabelComponents(
				new LabelBuilder({label: "Factor to remove"}).setStringSelectMenuComponent(
					builder => builder.setCustomId("factor").setPlaceholder("Select Factor to remove").setRequired(true).setOptions(
						this.ref.get().map(f => new StringSelectMenuOptionBuilder({label: `${f.name} (x${f.factor})`, value: `${f.name} (x${f.factor})`}))
					)
				)
			),
			async interaction => {
				if (!(interaction.member instanceof GuildMember)) return false;
				const factor = interaction.fields.getStringSelectValues("factor");
				if (factor.length !== 1) throw new CommandError("Corrupt data received!");

				const factors = this.ref.get();
				this.ref.set(factors.filter(f => `${f.name} (x${f.factor})` !== factor[0]));

				await interaction.editReply({content: `Removed factor button ${factor[0]}`});
				return true;
			}
		);

		return () => {
			const factors = this.ref.get();
			addButton.setDisabled(factors.length >= 5);
			removeButton.setDisabled(factors.length === 0);
			return new ActionRowBuilder<ButtonBuilder>().addComponents(addButton, removeButton);
		}
	}

	getHint(): string {
		const factors = this.ref.get();
		return `Current factors: ${factors.length === 0 ? "None" : factors.map(f => `${f.name} (x${f.factor})`).join(", ")}. Add or remove factors using the buttons above!`;
	}
}