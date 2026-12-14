import { isTelegramReady, ownerChatId, sendMessage } from "../../lib/telegram";

// Sends a password note to the owner's Telegram. It never stops the password change:
// a missing bot or a Telegram error is only logged.
export async function tellOwnerQuietly(text: string) {
  const chatId = ownerChatId();
  if (!isTelegramReady() || !chatId) return;
  try {
    await sendMessage(chatId, text);
  } catch (error) {
    console.error("Could not send the password notice to Telegram:", error instanceof Error ? error.message : "unknown error");
  }
}
