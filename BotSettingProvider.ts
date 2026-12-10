import * as fs from "fs";
import {Guild, Interaction, Snowflake} from "discord.js";
import {client} from "./PointManager.js";
import {subscribe} from "./util/GameDataDistributor.js";
import {LimitedServerSettings, ServerContext} from "./util/ServerContext.js";
import {db} from "./db/DataBaseManager.js";

export interface MultiplierSetting {
	amount: number,
	end: number | null,
	description: string
}

export interface ServerSetting {
	roles: "all" | "highest",
	auto_points: boolean,
	readonly guild_id: Snowflake,
	tag: string | null,
	channel_id: Snowflake[],
	log_channel_id: string,
	update_channel_id: string,
	mod_roles: Snowflake[],
	rewards: {role_id: string, type: "points" | "wins", count: number}[],
	multiplier: MultiplierSetting | null,
	webhooks: {clan: string, url: string, channel: Snowflake}[],
	win_feed: Snowflake | null,
	claim_channel: Snowflake | null,
	claim_channel_description: string | null,
	factor_buttons: {name: string, factor: number}[],
	status: number // first bit: 1 = points imported from 3rd party
}

const rawServers: Map<Snowflake, ServerSetting> = new Map()
const servers: Map<Snowflake, ServerContext> = new Map();

import rawSettings from "./settings.json" with {type: "json"};
import {CommandError} from "./message/CommandError.js";
rawSettings.forEach((raw: Partial<ServerSetting>) => {
	if (!raw.guild_id) throw new Error("Found guild settings without a guild_id");
	rawServers.set(raw.guild_id, {...getDefaults(raw.guild_id), ...raw});
});

const settings = rawSettings.map((raw: Partial<ServerSetting>) => {
	if (!raw.guild_id) throw new Error("Found guild settings without a guild_id");
	return {...getDefaults(raw.guild_id), ...raw};
});
const indices: {[key: Snowflake]: number} = {};
const clanCache: {[key: string]: Snowflake[]} = {};

// TODO: remove this legacy initialization
for (const i in settings) {
	indices[settings[i].guild_id] = parseInt(i);

	let tag = settings[i].tag;
	if (tag !== null) {
		if (!clanCache.hasOwnProperty(tag)) {
			clanCache[tag] = [];
		}
		clanCache[tag].push(settings[i].guild_id);
	}

	for (const webhook of settings[i].webhooks) {
		subscribe(webhook.clan, webhook.url);
	}
}

await tryInitializeAll();

function tryInitialize(guild: Guild) {
	const settings = rawServers.get(guild.id);
	if (settings) {
		const context = new ServerContext(guild, settings);
		servers.set(guild.id, context);
		rawServers.delete(guild.id);

		context.rewards.loadRewards(settings);
	}
}

async function tryInitializeAll() {
	for (const id of rawServers.keys()) {
		const guild = await client.guilds.fetch(id).catch(e => {
			if (e.code === 10004) { // Unknown guild (either guild no longer exist or we don't have access to it anymore)
				console.log(`Removed unknown guild ${guild}`);
				rawServers.delete(id);
				db.control.deleteGuild({guild: id});
			}
			return null;
		});
		if (guild) tryInitialize(guild);
	}
}

export function getDefaults(guild: Snowflake): ServerSetting {
	return {roles: "all", auto_points: false, guild_id: guild, tag: null, channel_id: [], log_channel_id: "", update_channel_id: "", mod_roles: [], rewards: [], multiplier: null, webhooks: [], win_feed: null, claim_channel: null, claim_channel_description: null, factor_buttons: [], status: 0};
}

export function updateSettings() {
	fs.writeFile("./settings.json", JSON.stringify(settings, null, 4), (err) => {
		if (err) {
			console.error(err);
		}
	});
}

export function getServerContext(guild: Guild | null): ServerContext | null {
	if (!guild) return null;
	tryInitialize(guild);
	return servers.get(guild.id) || null;
}

export function requireServerContext(interaction: Interaction): ServerContext {
	const context = getServerContext(interaction.guild);
	if (!context) {
		throw new CommandError("This server has not been initialized yet! Please use `/setup` to initialize some basic settings.")
	}
	return context;
}

export function setServerSetting(setting: ServerSetting) {
	rawServers.set(setting.guild_id, setting);
	if (!indices.hasOwnProperty(setting.guild_id)) {
		indices[setting.guild_id] = Object.keys(indices).length;
		console.log(`Added new server ${setting.guild_id} at index ${settings.length}`);
	}
	settings[indices[setting.guild_id]] = setting;
	updateSettings();
}

export function removeServerSetting(guild: Snowflake) {
	rawServers.delete(guild);
	servers.delete(guild);

	if (indices.hasOwnProperty(guild)) {
		updateClanTag(settings[indices[guild]], null);
		settings.splice(indices[guild], 1);
		delete indices[guild];
		updateSettings();
		for (const i in settings) {
			indices[settings[i].guild_id] = parseInt(i);
		}
	}
}

export function updateClanTag(context: LimitedServerSettings, tag: string | null) {
	if (context.tag === tag) return;
	if (context.tag !== null && clanCache.hasOwnProperty(context.tag)) {
		clanCache[context.tag].splice(clanCache[context.tag].indexOf(context.guild_id), 1);
	}
	context.tag = tag;
	if (tag !== null) {
		if (!clanCache.hasOwnProperty(tag)) {
			clanCache[tag] = [];
		}
		clanCache[tag].push(context.guild_id);
	}
	updateSettings();
}

export function getGuildsForClan(clan: string): Snowflake[] {
	if (clanCache.hasOwnProperty(clan)) {
		return clanCache[clan];
	}
	return [];
}