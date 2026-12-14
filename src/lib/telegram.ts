import { env } from "../config/env";
import { AppError } from "./app-error";

// A small client for the Telegram Bot API (https://core.telegram.org/bots/api), with plain fetch.
// The bot token is part of every address, so addresses and raw errors are never logged or shown.

export type InlineButton = { text: string; url?: string; callback_data?: string };

type TelegramAnswer<Result> = { ok: boolean; result?: Result; description?: string };

// Telegram refuses a message longer than 4096 characters. Long messages are cut at line ends below this.
const MAX_MESSAGE_LENGTH = 4000;

export function isTelegramReady(): boolean {
  return Boolean(env.TELEGRAM_BOT_TOKEN);
}

export function ownerChatId(): string | undefined {
  return env.TELEGRAM_OWNER_CHAT_ID;
}

async function callTelegram<Result>(method: string, body: object): Promise<Result> {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new AppError(503, "The Telegram bot is not set up yet: TELEGRAM_BOT_TOKEN is missing on the server");
  }
  let answer: TelegramAnswer<Result>;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    answer = (await response.json()) as TelegramAnswer<Result>;
  } catch {
    // The original error can hold the address, and the address holds the token
    throw new AppError(502, `Telegram could not be reached (${method})`);
  }
  if (!answer.ok) {
    throw new AppError(502, `Telegram refused ${method}: ${answer.description ?? "no reason given"}`);
  }
  return answer.result as Result;
}

// Splits a long text at line ends, so no part is longer than Telegram allows
export function splitMessage(text: string, maxLength = MAX_MESSAGE_LENGTH): string[] {
  const parts: string[] = [];
  let current = "";
  for (const line of text.split("\n")) {
    const next = current === "" ? line : `${current}\n${line}`;
    if (next.length > maxLength && current !== "") {
      parts.push(current);
      current = line.slice(0, maxLength);
    } else {
      current = next.slice(0, maxLength);
    }
  }
  parts.push(current);
  return parts;
}

// Sends HTML text (<b>bold</b>). The buttons go under the last part.
export async function sendMessage(chatId: string, text: string, buttons: InlineButton[][] = []) {
  const parts = splitMessage(text);
  for (const [index, part] of parts.entries()) {
    const isLast = index === parts.length - 1;
    await callTelegram("sendMessage", {
      chat_id: chatId,
      text: part,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...(isLast && buttons.length > 0 ? { reply_markup: { inline_keyboard: buttons } } : {}),
    });
  }
}

// The small note that pops up after a button is pressed
export function answerButton(callbackQueryId: string, text: string) {
  return callTelegram("answerCallbackQuery", { callback_query_id: callbackQueryId, text });
}

// Replaces the buttons under a message, for example without the row that was just pressed
export function replaceButtons(chatId: string, messageId: number, buttons: InlineButton[][]) {
  return callTelegram("editMessageReplyMarkup", {
    chat_id: chatId,
    message_id: messageId,
    reply_markup: { inline_keyboard: buttons },
  });
}

// Tells Telegram where to send the bot's messages and button presses.
// Telegram sends secretToken back in a header, so the API knows the call came from Telegram.
export async function setWebhook(url: string, secretToken: string) {
  await callTelegram("setWebhook", {
    url,
    secret_token: secretToken,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: true,
  });
  await callTelegram("setMyCommands", { commands: [{ command: "today", description: "আজকের কাজের তালিকা" }] });
}
