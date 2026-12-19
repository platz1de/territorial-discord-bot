import {EmbedComponent} from "./EmbedComponent.js";
import {format, toRewardString} from "../util/EmbedUtil.js";
import {inlineCode, userMention} from "discord.js";
import {PointMultiplier, TransactionInfo} from "../util/PointTransaction.js";

export class PointTransactionMessageComponent extends EmbedComponent {
	private readonly transaction: TransactionInfo;
	private shortDescription = false;
	private includeRewards = true;

	constructor(transaction: TransactionInfo) {
		if (transaction.parts.length === 0) throw new Error("Message component should affect at least one user!");
		super(transaction.parts.length === 1 ? transaction.parts[0].member : null);
		this.transaction = transaction;
	}

	withShortDescription(): this {
		this.shortDescription = true;
		return this;
	}

	// TODO: we probably want to show rewards everywhere, this is mostly to preserve old behaviour for now
	withoutRewards(): this{
		this.includeRewards = false;
		return this;
	}

	toString() {
		if (this.transaction.points === 0 && this.transaction.wins === 0) return "Nothing happened?";

		if (this.shortDescription) return this.userList();

		const multipliers = formatMultiplier(this.transaction.multipliers);
		const localMultipliers = formatMultiplier(this.transaction.parts[0].multipliers);
		if (Math.abs(this.transaction.wins) === 1) {
			return `${this.transaction.wins === 1 ? "Registered" : "Removed"} win of ${format(Math.ceil(this.transaction.points))}${optionalInlineCode(this.transaction.parts.length === 1 ? multipliers + localMultipliers : multipliers)} points ${this.transaction.wins === 1 ? "to" : "from"} ${this.userString()}`
		}

		if (this.transaction.parts.length === 1) {
			return `Modified ${this.transaction.points !== 0 ? "points" : "wins"} of ${userMention(this.transaction.parts[0].member)} by ${format(this.transaction.points !== 0 ? this.transaction.points : this.transaction.wins)}${this.transaction.points !== 0 ? optionalInlineCode(multipliers + localMultipliers) : ""}${this.transaction.points !== 0 && this.transaction.wins !== 0 ? ` and wins by ${this.transaction.wins}` : ""}${this.includeRewards ? toRewardString(this.transaction.parts[0].rewards, this.isPersonal(), false) : ""}`;
		}

		throw new Error("Failed to format point transaction")
	}

	private userString() {
		if (this.transaction.parts.length !== 1) return "\n" + this.userList();
		return `${this.isPersonal() ? "your" : userMention(this.transaction.parts[0].member) + "'s"} balance${this.includeRewards ? toRewardString(this.transaction.parts[0].rewards, this.isPersonal(), false) : ""}`;
	}

	private userList() {
		return this.transaction.parts.map(part =>
			userMention(part.member) + optionalInlineCode(formatMultiplier(part.multipliers)) + (this.includeRewards ? toRewardString(part.rewards, this.isPersonal(), true) : "")).join("\n");
	}

	protected updateContent() {
		this.setDescription(this.toString());
	}
}

function formatMultiplier(multiplier: readonly PointMultiplier[]) {
	return multiplier.map(m => ` x ${m.factor} (${m.name})`).join("");
}

function optionalInlineCode(content: string) {
	return content ? inlineCode(content) : "";
}