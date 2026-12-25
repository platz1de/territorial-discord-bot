import {ActionRowBuilder, ButtonBuilder, ButtonStyle, GuildMember, PermissionFlagsBits, TextInputStyle} from "discord.js";
import {Ref} from "../util/ReferenceableObject.js";
import {SettingContainer} from "./SettingContainer.js";
import {InteractableMessage} from "../message/InteractableMessage.js";
import {CommandError} from "../message/CommandError.js";

export class StringSetting extends SettingContainer<string | null> {
	private readonly maxLength: number;
	private readonly transform: (value: string) => string;

	constructor(ref: Ref<string | null>, maxLength: number, transform: (value: string) => string = v => v) {
		super(ref);
		this.maxLength = maxLength;
		this.transform = transform;
	}

	get(): string | null {
		return this.ref.get();
	}

	async warnings() {
		return [];
	}

	getElement(title: string, message: InteractableMessage) {
		const button = message.createModalButton({style: ButtonStyle.Secondary, label: "Edit"},
			builder => builder.setTitle(`Edit ${title}`).addLabelComponents(
				builder => builder.setLabel(`New ${title}`).setTextInputComponent(
					builder => builder.setCustomId("value").setMaxLength(this.maxLength).setStyle(this.maxLength > 50 ? TextInputStyle.Paragraph : TextInputStyle.Short)
				)
			), async interaction => {
				if (!(interaction.member instanceof GuildMember)) return false;
				if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
					throw new CommandError("You don't have permission to manage the guild!");
				}

				const raw = interaction.fields.getTextInputValue("value");
				const value = this.transform(raw).trim();
				this.ref.set(value === "" ? null : value);
				return true;
			});

		return () => new ActionRowBuilder<ButtonBuilder>().addComponents(button);
	}

	getHint(): string {
		return `Current value: ${this.ref.get() ?? "None"}. Press the button above to change (value is optional).`;
	}
}