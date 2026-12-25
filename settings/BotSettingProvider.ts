import * as fs from "fs";
import {Guild, Interaction, Snowflake} from "discord.js";
import {client} from "../PointManager.js";
import {ServerContext} from "./ServerContext.js";
import rawSettings from "../settings.json" with {type: "json"};
import {subscribe, unsubscribe} from "../util/GameDataDistributor.js";
import {CommandError} from "../message/CommandError.js";
import {ReferencableObject} from "../util/ReferenceableObject.js";
import {getOrSendMessage} from "../util/ClaimWinChannel.js";

export interface MultiplierSetting {
	amount: number,
	end: number | null,
	description: string
}

export type ServerSetting = {
	roles: "all" | "highest",
	auto_points: boolean,
	readonly guild_id: Snowflake,
	tag: string | null,
	channel_id: Snowflake[],
	log_channel_id: Snowflake | null,
	update_channel_id: Snowflake | null,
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

let dirty = false;
const servers: Map<Snowflake, ServerSetting> = new Map();
const contexts: Map<Snowflake, ServerContext> = new Map();
const clanCache: Map<string, Set<ServerContext>> = new Map();

export function loadSettings(): void {
	for (const saved of rawSettings as Partial<ServerSetting>[]) {
		if (!saved.guild_id) throw new Error("Found guild settings without a guild_id");
		const guild = client.guilds.cache.get(saved.guild_id);
		if (!guild) {
			console.log(`Skipping unknown guild ${saved.guild_id}`);
			return;
		}

		createServerContext(guild, {...getDefaults(saved.guild_id), ...saved});
	}

	setInterval(() => {
		if (dirty) {
			updateSettings();
			dirty = false;
		}
	}, 60 * 1000);
}

export function getDefaults(guild: Snowflake): ServerSetting {
	return {roles: "all", auto_points: false, guild_id: guild, tag: null, channel_id: [], log_channel_id: "", update_channel_id: "", mod_roles: [], rewards: [], multiplier: null, webhooks: [], win_feed: null, claim_channel: null, claim_channel_description: null, factor_buttons: [], status: 0};
}

function updateSettings() {
	fs.writeFile("./settings.json", JSON.stringify(Array.from(servers.values()), null, 4), (err) => {
		if (err) {
			console.error(err);
		}
	});
}

export function getServerContext(guild: Guild | null): ServerContext | null {
	if (!guild) return null;
	return contexts.get(guild.id) || null;
}

export function requireServerContext(interaction: Interaction): ServerContext {
	const context = getServerContext(interaction.guild);
	if (!context) {
		throw new CommandError("This server has not been initialized yet! Please use `/setup` to initialize some basic settings.")
	}
	return context;
}

export function createServerContext(guild: Guild, settings: ServerSetting) {
	if (guild.id !== settings.guild_id) throw new Error(`Server id ${guild.id} does not match ${settings.guild_id} of settings`);
	if (servers.has(guild.id)) throw new Error(`Server ${guild.id} already exists`);

	const context = new ServerContext(guild, new ReferencableObject(settings, (key, old) => {
		dirty = true;

		if (key === "claim_channel" || key === "claim_channel_description" || key === "factor_buttons") {
			getOrSendMessage(context).catch(() => {});
		} else if (key === "tag") {
			const newTag = context.clan.get();
			const oldTag = old as ServerSetting["tag"];
			if (oldTag === newTag) return;

			if (oldTag) clanCache.get(oldTag)?.delete(context);

			if (newTag) {
				if (!clanCache.has(newTag)) clanCache.set(newTag, new Set());
				clanCache.get(newTag)?.add(context);
			}
		}
	}));

	console.log(`Added new server ${guild.id}`); // TODO: don't log when initializing
	servers.set(guild.id, settings);
	contexts.set(guild.id, context);
	dirty = true;

	if (settings.tag) {
		if (!clanCache.has(settings.tag)) {
			clanCache.set(settings.tag, new Set());
		}
		clanCache.get(settings.tag)?.add(context);
	}

	context.getWebhooks().forEach(webhook => subscribe(webhook.clan, webhook.url));
}

export function removeServerSetting(guild: Snowflake) {
	const context = contexts.get(guild);
	if (context) {
		const tag = context.clan.get();
		if (tag) clanCache.get(tag)?.delete(context);

		context.getWebhooks().forEach(webhook => unsubscribe(webhook.clan, webhook.url));
	}

	servers.delete(guild);
	contexts.delete(guild);
	dirty = true;
}

export function getServersForClan(tag: string): ReadonlySet<ServerContext> {
	return clanCache.get(tag) ?? new Set();
}