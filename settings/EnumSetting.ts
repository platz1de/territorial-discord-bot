import {SettingContainer} from "./SettingContainer.js";
import {InteractableMessage} from "../message/InteractableMessage.js";
import {ActionRowBuilder, ButtonBuilder, ButtonStyle} from "discord.js";
import {MessageActionRowComponentBuilder} from "@discordjs/builders";
import {Ref} from "../util/ReferenceableObject.js";

export class EnumSetting<T extends string> extends SettingContainer<T> {
	private readonly options: T[];

	constructor(ref: Ref<T>, options: T[]) {
		super(ref);
		this.options = options;
	}

	is(value: T): boolean {
		return this.ref.get() === value;
	}

	async warnings(): Promise<string[]> {
		return [];
	}

	getElement(_: string, message: InteractableMessage): () => ActionRowBuilder<MessageActionRowComponentBuilder> {
		const button = new ButtonBuilder().setStyle(ButtonStyle.Secondary);

		message.addInteractiveComponent(button, async () => {
			const currentIndex = this.options.indexOf(this.ref.get());
			this.ref.set(this.options[(currentIndex + 1) % this.options.length]);
			return true;
		});

		return () => {
			button.setLabel(this.ref.get());
			return new ActionRowBuilder<ButtonBuilder>().addComponents(button);
		}
	}

	getHint(): string {
		const current = this.ref.get();
		return `Options: ${this.options.map(o => o === current ? `**${o}**` : o).join(", ")}. Click button above to cycle through options.`;
	}
}