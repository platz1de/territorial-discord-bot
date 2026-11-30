import {Guild, Snowflake} from "discord.js";
import {normalizeChanges, RewardAnswer} from "./RewardManager.js";
import {toRewardString} from "./EmbedUtil.js";
import {getServerContext, MultiplierSetting} from "../BotSettingProvider.js";
import {db} from "../db/DataBaseManager.js";
import {PointTransactionMessageComponent} from "../message/PointTransactionMessageComponent.js";

export async function createPointTransaction(member: Snowflake, guild: Guild, multiplier: MultiplierSetting | null, points: number, wins: number) {
	const transaction = new PointTransaction(member, guild, multiplier);
	await transaction.edit(points, wins);
	return transaction;
}

// TODO: this should also fixate the day that daily data is added to
export class PointTransaction {
	readonly member: Snowflake;
	private readonly guild: Guild;
	private points: number = 0;
	private wins: number = 0;
	private rewards: RewardAnswer[] = [];
	private readonly multiplier: MultiplierSetting | null; // TODO: allow arbitrary factors to be used here (including button factors)

	constructor(member: Snowflake, guild: Guild, multiplier: MultiplierSetting | null) {
		this.member = member;
		this.multiplier = multiplier;
		this.guild = guild;
	}

	/**
	 * Change the points of this transaction.
	 * @param newPoints new point amount, may be a float.
	 */
	async editPoints(newPoints: number) {
		await this.edit(newPoints, this.wins);
	}

	/**
	 * Change the points and wins of this transaction.
	 * @param newPoints new point amount, may be a float.
	 * @param newWins new win amount.
	 */
	async edit(newPoints: number, newWins: number) {
		if (isNaN(newPoints) || isNaN(newWins)) throw new Error("Invalid arguments");
		if (newPoints === this.points && newWins === this.wins) return;

		const context = getServerContext(this.guild);
		if (!context) return;

		const pointDiff = Math.ceil(newPoints * (this.multiplier ? this.multiplier.amount : 1)) - Math.ceil(this.points * (this.multiplier ? this.multiplier.amount : 1));
		newWins = Math.round(newWins);

		db.daily.modify({guild: this.guild.id, member: this.member, points: pointDiff, wins: newWins - this.wins});
		const row = db.total.modify({guild: this.guild.id, member: this.member, points: pointDiff, wins: newWins - this.wins});

		const rewardChanges = await this.guild.members.fetch(this.member).then(async member =>
			(await context.rewards.checkChanges(member, "points", row.points - pointDiff, row.points))
				.concat(await context?.rewards.checkChanges(member, "wins", row.wins - newWins - this.wins, row.wins)))
			.catch(() => []);

		this.rewards = normalizeChanges(this.rewards, rewardChanges);
		this.points = newPoints;
		this.wins = newWins;
	}

	toMessageComponent() {
		return new PointTransactionMessageComponent(this.points, this.wins, [{transaction: this, factor: 1}], this.multiplier);
	}

	formatRewardString(personal: boolean, short: boolean) {
		return toRewardString(this.rewards, personal, short);
	}
}