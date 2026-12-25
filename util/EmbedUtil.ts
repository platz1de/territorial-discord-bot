import {Colors, EmbedBuilder, User} from "discord.js";
import {RewardAnswer} from "../settings/RewardManager.js";
import {CommandError} from "../message/CommandError.js";

export function createErrorEmbed(user: User, message: string) {
	return {embeds: [new EmbedBuilder().setAuthor({name: user.tag, iconURL: user.displayAvatarURL()}).setDescription(message).setTimestamp().setColor(Colors.Red).toJSON()]};
}

export function createConfirmationEmbed(user: User, message: string) {
	return {embeds: [new EmbedBuilder().setAuthor({name: user.tag, iconURL: user.displayAvatarURL()}).setDescription(message).setTimestamp().setColor(Colors.Green).toJSON()]};
}

export function toRewardString(rewards: readonly RewardAnswer[], personal: boolean, short: boolean) {
	if (rewards.length === 0) return "";
	if (rewards[0].type === "Removed") personal = false;
	return (short ? "\n" : "\n\n") + (personal ? "You gained" : rewards[0].type) + (rewards.length === 1 ? " " : ":\n") + rewards.map(r => `<@&${r.role_id}> for reaching ${r.role_amount} ${r.role_type}`).join("\n") + (personal ? "\nKeep up the good work! 💪" : "");
}

export function format(points: number) {
	if (isNaN(points) || points === null) return "0";
	return points.toString().replace(/(.)(?=(\d{3})+$)/g, "$1.");
}

export function formatTime(time: number) {
	let res = "";
	const days = Math.floor(time / 86400);
	if (days > 0) res += `${days}d `;
	const hours = Math.floor(time / 3600) % 24;
	if (hours > 0) res += `${hours}h `;
	const minutes = Math.floor(time / 60) % 60;
	if (minutes > 0) res += `${minutes}m `;
	const seconds = Math.floor(time) % 60;
	if (seconds > 0) res += `${seconds}s`;
	return res.trim();
}

export const POINT_PATTERN = /^-?\d{1,5}(?:\s*[x*×]\s*-?\d{1,5}){0,5}/;

export function parsePointInput(input: string, allowNegative = false) {
	const parts = input.match(POINT_PATTERN)?.[0].replaceAll(/\s/g, "").split(/[x*×]/) ?? [];

	if (parts.length === 0) {
		throw new CommandError("⚠ You need to specify a positive amount of points!");
	}

	let points = 1;
	for (const factor of parts) {
		points *= parseInt(factor);
	}

	validatePointInput(points, allowNegative);

	return points;
}

export function validatePointInput(points: number, allowNegative = false) {
	if ((!allowNegative && points < 0) || points === 0 || isNaN(points)) {
		throw new CommandError("⚠ You need to specify a positive amount of points!");
	}
	if (points > 1024 || points < -1024) { // 2 * 512
		throw new CommandError("⚠ Please only add as many points as you have gained!");
	}
}