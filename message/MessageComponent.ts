import {Snowflake} from "discord.js";

export abstract class MessageComponent {
	private readonly target: Snowflake | null;
	private personal = false;

	protected constructor(target: Snowflake | null) {
		this.target = target;
	}

	addressUser(user: Snowflake): this {
		this.personal = this.target === user;
		return this;
	}

	protected isPersonal() {
		return this.personal;
	}

	abstract toString(): string;
}