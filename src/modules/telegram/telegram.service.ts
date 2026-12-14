import { AppError } from "../../lib/app-error";
import { dateFromDateOnly } from "../../lib/date-only";
import { hourInDhaka, todayInDhaka } from "../../lib/dhaka-time";
import { answerButton, isTelegramReady, ownerChatId, replaceButtons, sendMessage, setWebhook } from "../../lib/telegram";
import { findBillOwner, markToLetPosted } from "../reminders/reminders.data.repository";
import { hideElectricityFor, markMessageSent, setSnooze } from "../reminders/reminders.repository";
import { snoozeLabel, snoozeUntil } from "../reminders/reminders.rules";
import { sendTodayToOwner } from "../reminders/reminders.service";
import { getReminderSettings } from "../reminders/reminders.settings.service";
import { monthStart } from "../rent-charges/rent-charges.rules";
import { updatePalliBidyut } from "../utility-bills/utility-bills.service";
import { type ButtonAction, decodeButton, type MessageTarget } from "./telegram.codes";
import { webhookSecret } from "./telegram.secrets";
import type { CallbackQuery, TelegramUpdate } from "./telegram.validation";

// What the bot does with a message or a button press. It only answers the owner's chat.
// It understands /start and /today, and its own buttons. Anything else gets a short help line.

const HELP = [
  "🏠 কে.আর ভিলা বট চালু আছে।",
  "",
  "/today — আজকের কাজের তালিকা",
  "",
  "প্রতিদিন আপনার ঠিক করা সময়ে কাজের তালিকা পাঠাব। কোনো কাজ না থাকলে মেসেজ পাঠাব না।",
].join("\n");

// The note that pops up after a button is pressed. Telegram cuts these at 200 characters.
const NOTES = {
  oldButton: "পুরোনো বাটন। /today দিয়ে নতুন তালিকা নিন।",
  snoozeGone: "এই রিমাইন্ডারের সময়টি আর সেটিংসে নেই।",
  snoozed: (label: string) => `ঠিক আছে, ${label} আবার মনে করিয়ে দেব।`,
  electricityHidden: "আজ আর বিদ্যুৎ বিল যোগ করার কথা মনে করাব না।",
  sent: "মেসেজ পাঠানো হয়েছে হিসেবে রাখা হলো। ✅",
  palliBidyutPaid: "পল্লী বিদ্যুতের বিল জমা হয়েছে হিসেবে রাখা হলো। ✅",
  toLetPosted: "To-Let সাইন লাগানো হয়েছে হিসেবে রাখা হলো। ✅",
  failed: "কাজটা হয়নি। আবার চেষ্টা করুন।",
  failedBecause: (reason: string) => `কাজটা হয়নি। কারণ: ${reason}`,
};

// Tells Telegram where to send updates. apiOrigin is this API's public https address.
export async function setUpWebhook(apiOrigin: string) {
  if (!isTelegramReady()) {
    throw new AppError(503, "Add TELEGRAM_BOT_TOKEN on Render first, then run this again");
  }
  if (!apiOrigin.startsWith("https://")) {
    throw new AppError(400, `Telegram only calls https addresses. Run this on the live API, not ${apiOrigin}.`);
  }
  const webhookUrl = `${apiOrigin}/api/v1/hooks/telegram`;
  await setWebhook(webhookUrl, webhookSecret());
  return { webhookUrl, ownerChatIdSet: Boolean(ownerChatId()) };
}

export async function handleUpdate(update: TelegramUpdate, apiOrigin: string) {
  const owner = ownerChatId();

  if (update.message) {
    const chatId = String(update.message.chat.id);
    const text = (update.message.text ?? "").trim();
    // Before the owner's chat id is saved, /start tells the owner the number to save. Nothing else is answered.
    if (!owner) {
      if (text.startsWith("/start")) {
        await sendMessage(
          chatId,
          `আপনার Telegram Chat ID:\n<code>${chatId}</code>\n\nRender-এর Environment Variables-এ TELEGRAM_OWNER_CHAT_ID হিসেবে এই নম্বরটি দিন।`,
        );
      }
      return;
    }
    if (chatId !== owner) return;
    if (text.startsWith("/today")) {
      await sendTodayToOwner(apiOrigin);
    } else {
      await sendMessage(owner, HELP);
    }
    return;
  }

  const query = update.callback_query;
  if (query && owner && String(query.from.id) === owner) {
    await handleButton(query);
  }
}

async function handleButton(query: CallbackQuery) {
  const action = query.data ? decodeButton(query.data) : null;
  if (!action) {
    await answerButton(query.id, NOTES.oldButton);
    return;
  }
  let note: string;
  try {
    note = await runAction(action);
  } catch (error) {
    note = error instanceof AppError ? NOTES.failedBecause(error.message) : NOTES.failed;
    await answerButton(query.id, note.slice(0, 190));
    return;
  }
  await answerButton(query.id, note);
  await removePressedRow(query);
}

// Does what the button says and returns the note that pops up
async function runAction(action: ButtonAction): Promise<string> {
  const now = new Date();
  const today = todayInDhaka(now);

  switch (action.type) {
    case "SNOOZE": {
      const settings = await getReminderSettings();
      const option = settings.snoozeOptions[action.index];
      if (!option) return NOTES.snoozeGone;
      await setSnooze(snoozeUntil(option, now, today, hourInDhaka(now)));
      return NOTES.snoozed(snoozeLabel(option));
    }
    case "HIDE_ELECTRICITY":
      await hideElectricityFor(dateFromDateOnly(today));
      return NOTES.electricityHidden;
    case "SENT":
      await markSent(action.target, today);
      return NOTES.sent;
    case "PALLI_BIDYUT_PAID":
      await updatePalliBidyut(null, action.billId, { paidOn: today });
      return NOTES.palliBidyutPaid;
    case "TO_LET_POSTED":
      if (!(await markToLetPosted(action.tenancyId))) throw new AppError(404, "ভাড়াটিয়া পাওয়া যায়নি");
      return NOTES.toLetPosted;
  }
}

async function markSent(target: MessageTarget, today: string) {
  const sentOn = dateFromDateOnly(today);
  if ("billId" in target) {
    const bill = await findBillOwner(target.billId);
    if (!bill) throw new AppError(404, "বিল পাওয়া যায়নি");
    await markMessageSent(bill.tenancyId, target.kind, bill.month, sentOn);
    return;
  }
  await markMessageSent(target.tenancyId, target.kind, monthStart(target.month), sentOn);
}

// The pressed button's row disappears, so the same thing is not pressed twice
async function removePressedRow(query: CallbackQuery) {
  const message = query.message;
  if (!message?.reply_markup) return;
  const rows = message.reply_markup.inline_keyboard.filter(
    (row) => !row.some((button) => button.callback_data === query.data),
  );
  await replaceButtons(String(message.chat.id), message.message_id, rows);
}
