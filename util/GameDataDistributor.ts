import {Snowflake, WebhookClient} from "discord.js";
import {client} from "../PointManager.js";
import {sendToFeed} from "./ClaimWinFeed.js";
import {ClanGame} from "./ClanGame.js";

let cache: ClanGame[] = [];
let subscribers: Map<Snowflake, Set<string>> = new Map();

export function addToCache(data: string) {
	let message = JSON.parse(data).data;

	//Parse Game Result
	const result: ClanGame = new ClanGame( message );

	//Check that the object has been initialised to non default values
	if ( result.isDefault ) return;
	clearCache();

	const msg = `**${result.clan}**    ${result.map}    ${result.contest ? "2 x " : ""}${result.playerCount}  [${result.prevClanPoints}->${result.currClanPoints}]`;
	sendToSubscribers(result.clan, msg);
	sendToSubscribers("ALL", msg);
	sendToFeed(result.clan, msg, result.playerCount * (result.contest ? 2 : 1), result).catch(() => {});

	cache.push(result);
}

function sendToSubscribers(clan: Snowflake, message: string) {
	for (const webhook of subscribers.get(clan) || []) {
		const wh = new WebhookClient({url: webhook});
		// TODO: unsubscribe if webhook no longer exists
		wh.send({
			content: message,
			username: client.user?.username,
			avatarURL: client.user?.displayAvatarURL()
		}).catch(() => {});
	}
}

export function subscribe(clan: Snowflake, webhook: string) {
	if (!subscribers.has(clan)) {
		subscribers.set(clan, new Set());
	}
	subscribers.get(clan)?.add(webhook);
}

export function unsubscribe(clan: Snowflake, webhook: string) {
	subscribers.get(clan)?.delete(webhook);
}

export function getCacheForClan(clan: Snowflake): ClanGame[] {
	return cache.filter(entry => entry.clan === clan);
}

export function clearCache() {
	cache = cache.filter(entry => entry.timestamp + 300000 > Date.now()); //5 minutes
}