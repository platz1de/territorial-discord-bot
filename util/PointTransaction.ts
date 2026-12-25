import {Snowflake} from "discord.js";
import {normalizeChanges, RewardAnswer} from "../settings/RewardManager.js";
import {db} from "../db/DataBaseManager.js";
import {PointTransactionMessageComponent} from "../message/PointTransactionMessageComponent.js";
import {Mutable} from "./UtilityTypes.js";
import {ServerContext} from "../settings/ServerContext.js";

export type PointMultiplier = Readonly<{
	name: string;
	factor: number;
}>;

export type UserTransactionPart = Readonly<{
	member: Snowflake;
	multipliers: readonly PointMultiplier[];
	rewards: readonly RewardAnswer[];
}>;

export type TransactionInfo = Readonly<{
	points: number;
	wins: number;
	multipliers: readonly PointMultiplier[];
	parts: readonly UserTransactionPart[];
}>;

type UserPartCache = {info: Mutable<UserTransactionPart>, points: number, wins: number};

// TODO: this should also fixate the day that daily data is added to
export class PointTransaction {
	private readonly context: ServerContext;
	private readonly info: Mutable<TransactionInfo>;
	private readonly parts: Map<Snowflake, UserPartCache> = new Map();

	constructor(context: ServerContext, points: number, wins: number, ...multipliers: PointMultiplier[]) {
		this.context = context;
		this.info = {points, wins, multipliers, parts: []};
	}

	/**
	 * Change the points of this transaction.
	 * @param newPoints new point amount, may be a float.
	 */
	async editPoints(newPoints: number) {
		await this.edit(newPoints, this.info.wins);
	}

	/**
	 * Change the points and wins of this transaction.
	 * @param newPoints new point amount, may be a float.
	 * @param newWins new win amount.
	 */
	async edit(newPoints: number, newWins: number) {
		this.info.points = newPoints;
		this.info.wins = newWins;

		await this.updateAll();
	}

	/**
	 * Apply the transaction to a user.
	 * @param userId user to apply the transaction to.
	 * @param multipliers multipliers to apply.
	 */
	async apply(userId: Snowflake, ...multipliers: PointMultiplier[]) {
		const part = this.parts.get(userId) ?? this.create(userId);
		part.info.multipliers = multipliers;
		await this.update(part);
	}

	isEmpty(): boolean {
		return this.parts.size === 0;
	}

	getPart(user: Snowflake): UserTransactionPart | undefined {
		return this.parts.get(user)?.info;
	}

	/**
	 * Convert the transaction to a message component.
	 * @param userId if provided, only includes the specified user's part.
	 */
	toMessageComponent(userId: Snowflake | null = null) {
		if (userId) {
			const part = this.parts.get(userId);
			return new PointTransactionMessageComponent({
				points: this.info.points,
				wins: this.info.wins,
				multipliers: this.info.multipliers,
				parts: part ? [part.info] : [],
			});
		}
		return new PointTransactionMessageComponent(this.info);
	}

	private create(userId: Snowflake): UserPartCache {
		const newPart = {member: userId, multipliers: [], rewards: []};
		this.info.parts.push(newPart);
		const cache = {info: newPart, points: 0, wins: 0};
		this.parts.set(userId, cache);
		return cache;
	}

	private async updateAll() {
		for (const part of this.parts.values()) {
			await this.update(part);
		}
	}

	private async update(cache: UserPartCache) {
		const multiplier = this.info.multipliers.reduce((a, b) => a * b.factor, 1)
			* cache.info.multipliers.reduce((a, b) => a * b.factor, 1);
		const newPoints = Math.ceil(this.info.points * multiplier);
		const newWins = Math.round(this.info.wins);

		if (newPoints === cache.points && newWins === cache.wins) return;

		const pointDiff = newPoints - cache.points;
		const winDiff = newWins - cache.wins;

		if (isNaN(pointDiff) || isNaN(winDiff)) throw new Error("Tried to update transaction with invalid values");

		db.daily.modify({guild: this.context.guild.id, member: cache.info.member, points: pointDiff, wins: winDiff});
		const row = db.total.modify({guild: this.context.guild.id, member: cache.info.member, points: pointDiff, wins: winDiff});

		const rewardChanges = await this.context.guild.members.fetch(cache.info.member).then(async member =>
			(await this.context.rewards.checkChanges(member, "points", row.points - pointDiff, row.points))
				.concat(await this.context.rewards.checkChanges(member, "wins", row.wins - newWins + this.info.wins, row.wins)))
			.catch(() => []);

		cache.info.rewards = normalizeChanges(cache.info.rewards, rewardChanges);
		cache.points = newPoints;
		cache.wins = newWins;
	}
}