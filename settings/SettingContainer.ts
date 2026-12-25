import {ActionRowBuilder, Guild} from "discord.js";
import {Ref} from "../util/ReferenceableObject.js";
import {MessageActionRowComponentBuilder} from "@discordjs/builders";
import {InteractableMessage} from "../message/InteractableMessage.js";

export abstract class SettingContainer<T> {
	protected readonly ref: Ref<T>;

	constructor(ref: Ref<T>) {
		this.ref = ref;
	}

	abstract warnings(guild: Guild): Promise<string[]>;

	abstract getElement(title: string, message: InteractableMessage): ()  => ActionRowBuilder<MessageActionRowComponentBuilder>;

	abstract getHint(): string;
}