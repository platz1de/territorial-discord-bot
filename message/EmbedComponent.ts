import {APIEmbed} from "discord-api-types/v10";
import {ColorResolvable, Colors, EmbedBuilder, Snowflake, User} from "discord.js";

// TODO: Long-term we'll want to fully switch to components v2 and use ContainerBuilder here
export abstract class EmbedComponent extends EmbedBuilder {
	private dynamicColor: ColorResolvable | null = null;
	private readonly target: Snowflake | null;
	private personal = false;

	protected constructor(target: Snowflake | null) {
		super();
		this.target = target;
	}

	// TODO: Remove this again when we have message contexts
	withAuthor(author: User): this {
		this.setAuthor({name: author.tag, iconURL: author.displayAvatarURL()});
		return this;
	}

	addressUser(user: User): this {
		this.personal = this.target === user.id;
		if (this.dynamicColor) this.setColor(this.isPersonal() ? this.dynamicColor : Colors.Yellow);
		return this;
	}

	setDynamicColor(color: ColorResolvable): this {
		this.dynamicColor = color;
		this.setColor(this.isPersonal() ? color : Colors.Yellow);
		return this;
	}

	protected isPersonal() {
		return this.personal;
	}

	protected abstract updateContent(): void;

	toJSON(): APIEmbed {
		this.setTimestamp();
		this.updateContent();
		return super.toJSON();
	}
}