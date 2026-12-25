import {Message, MessageEditOptions, MessageReplyOptions} from "discord.js";

// TODO: remove this placeholder when we have proper contexts
export function buildMessageReplyContext(message: Message) {
	let last: Message | null = null;
	return async (content: MessageEditOptions & MessageReplyOptions) => {
		if (last) {
			return await last.edit(content);
		} else {
			return last = await message.reply(content);
		}
	}
}