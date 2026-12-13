import {MessageComponent} from "./MessageComponent.js";
import {TransactionPart} from "../util/BulkPointTransaction.js";
import {format} from "../util/EmbedUtil.js";
import {ColorResolvable, Colors, EmbedBuilder, User, userMention} from "discord.js";
import {MultiplierSetting} from "../BotSettingProvider.js";

export class PointTransactionMessageComponent extends MessageComponent {
	private readonly points: number;
	private readonly wins: number;
	private readonly parts: TransactionPart[];
	private readonly multiplier: MultiplierSetting | null;
	private shortDescription = false;
	private includeRewards = true;

	constructor(points: number, wins: number, parts: TransactionPart[], multiplier: MultiplierSetting | null) {
		if (parts.length === 0) throw new Error("Message component should include at least one transaction part!");
		super(parts.length === 1 ? parts[0].transaction.member : null);
		this.points = points;
		this.wins = wins;
		this.parts = parts;
		this.multiplier = multiplier;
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
		if (this.points === 0 && this.wins === 0) return "Nothing happened?";

		if (this.shortDescription) return this.userList();

		if (Math.abs(this.wins) === 1) {
			return `${this.wins === 1 ? "Registered" : "Removed"} win of ${format(Math.ceil(this.points * this.wins))} ${this.multiplier ? `\`x ${this.multiplier.amount} (multiplier)\` ` : ``}points ${this.wins === 1 ? "to" : "from"} ${this.userString()}`
		}

		if (this.parts.length === 1) {
			return `Modified ${this.points !== 0 ? "points" : "wins"} of ${userMention(this.parts[0].transaction.member)} by ${format(this.points !== 0 ? this.points : this.wins)}${this.points !== 0 && this.wins !== 0 ? ` and wins by ${this.wins}` : ""}` + this.parts[0].transaction.formatRewardString(this.isPersonal(), false);
		}

		throw new Error("Failed to format point transaction")
	}

	private userString() {
		if (this.parts.length !== 1) return "\n" + this.userList();
		// TODO: factor should be directly before multiplier (currently not really a problem since we always have factor = 1)
		return `${this.isPersonal() ? "your" : userMention(this.parts[0].transaction.member) + "'s"} balance${this.parts[0].factor === 1 ? "" : ` \`x ${this.parts[0].factor}\``}${this.includeRewards ? this.parts[0].transaction.formatRewardString(this.isPersonal(), false) : ""}`;
	}

	private userList() {
		return this.parts.map(part => userMention(part.transaction.member) + (part.factor === 1 ? "" : ` \`x ${part.factor}\``) + (this.includeRewards ? part.transaction.formatRewardString(this.isPersonal(), true) : "")).join("\n");
	}

	buildEmbed(author: User, color: ColorResolvable, addressUser: boolean = true, dynamicColor: boolean = true) {
		if (addressUser) this.addressUser(author);
		if (!this.isPersonal() && dynamicColor) color = Colors.Yellow;
		return new EmbedBuilder().setAuthor({name: author.tag, iconURL: author.displayAvatarURL()}).setDescription(this.toString()).setTimestamp().setColor(color);
	}
}