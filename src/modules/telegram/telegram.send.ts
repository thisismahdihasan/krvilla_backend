import { AppError } from "../../lib/app-error";
import { addDays } from "../../lib/date-only";
import { type InlineButton, ownerChatId, sendMessage } from "../../lib/telegram";
import { isDigestEmpty } from "../reminders/reminders.digest";
import type { DigestButton } from "../reminders/reminders.digest-buttons";
import type { DigestMessage } from "../reminders/reminders.digest.service";
import { encodeButton } from "./telegram.codes";
import { whatsappRedirectUrl } from "./telegram.links";
import { whatsappLinkKey } from "./telegram.secrets";

// Sends the bot's messages to the owner. apiOrigin is this API's public address (like
// https://krvilla-backend.onrender.com), for the WhatsApp links under the buttons.

// A WhatsApp link works for 2 more days, then the next daily message has a fresh one
const LINK_DAYS = 2;

export function requireOwnerChat(): string {
  const chatId = ownerChatId();
  if (!chatId) {
    throw new AppError(503, "TELEGRAM_OWNER_CHAT_ID is not set yet. Send /start to the bot to get the number.");
  }
  return chatId;
}

export function toTelegramButtons(rows: DigestButton[][], apiOrigin: string, today: string): InlineButton[][] {
  const expiresOn = addDays(today, LINK_DAYS);
  const key = whatsappLinkKey();
  return rows.map((row) =>
    row.map((button) =>
      "whatsapp" in button
        ? { text: button.text, url: whatsappRedirectUrl(apiOrigin, key, button.whatsapp, expiresOn) }
        : { text: button.text, callback_data: encodeButton(button.action) },
    ),
  );
}

// Returns false, and sends nothing, when nothing needs attention
export async function sendDigestToOwner(message: DigestMessage, apiOrigin: string): Promise<boolean> {
  if (isDigestEmpty(message.digest)) return false;
  const buttons = toTelegramButtons(message.buttons, apiOrigin, message.digest.today);
  await sendMessage(requireOwnerChat(), message.text, buttons);
  return true;
}
