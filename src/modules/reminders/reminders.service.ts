import { sendMessage } from "../../lib/telegram";
import { requireOwnerChat, sendDigestToOwner } from "../telegram/telegram.send";
import { isDigestEmpty } from "./reminders.digest";
import { buildTodaysDigest } from "./reminders.digest.service";

// For Swagger: see the daily message, or send it now, without waiting for its hour

export async function previewDigest() {
  const message = await buildTodaysDigest();
  return {
    empty: isDigestEmpty(message.digest),
    text: message.text,
    buttons: message.buttons.map((row) => row.map((button) => button.text)),
  };
}

// Sends today's message now. It does not count as the daily one, which still comes at its hour.
export async function sendDigestNow(apiOrigin: string) {
  return { sent: await sendDigestToOwner(await buildTodaysDigest(), apiOrigin) };
}

// /today in Telegram: today's message, or a short "nothing to do"
export async function sendTodayToOwner(apiOrigin: string) {
  const sent = await sendDigestToOwner(await buildTodaysDigest(), apiOrigin);
  if (!sent) {
    await sendMessage(requireOwnerChat(), "আজকের সব কাজ শেষ। আপাতত আর কিছু করতে হবে না। ✅");
  }
}
