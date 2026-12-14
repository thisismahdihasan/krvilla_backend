import { formatMonth } from "../receipts/receipt-text";
import type { ButtonAction, MessageTarget } from "../telegram/telegram.codes";
import type { Digest, PendingMessage } from "./reminders.digest";
import { debtKindOf, tenantBlocks } from "./reminders.digest-blocks";
import { type ReminderSettings, snoozeLabel } from "./reminders.rules";

// The buttons under the daily Telegram message, in the same order as the tenants above them:
//
//   [📲 2A মেসেজ পাঠান] [✅ 2A মেসেজ পাঠালাম]     <- WhatsApp, and "I sent it" (the pair goes away when pressed)
//   [🪧 1A To-Let লাগালাম]
//   [⚡ আজ বিল আসেনি]
//   [✅ 2A বিদ্যুৎ বিল দিলাম]                       <- the owner paid Palli Bidyut
//   [⏰ ১ ঘণ্টা পর মনে করাও]
//   [⏰ বিকাল ৪টায় মনে করাও]

export type DigestButton = { text: string; whatsapp: MessageTarget } | { text: string; action: ButtonAction };

// A tenant with one message today gets "2A". With two (rent and electricity on the same day),
// each says which one it is: "2A ভাড়ার", "2A বিদ্যুতের", and the month too if both are electricity.
function messageName(message: PendingMessage, sameDay: PendingMessage[]): string {
  const flat = message.tenant.flatCode;
  if (sameDay.length === 1) return flat;
  const kind = debtKindOf(message.target.kind);
  const word = kind === "RENT" ? "ভাড়ার" : "বিদ্যুতের";
  const sameKind = sameDay.filter((other) => debtKindOf(other.target.kind) === kind);
  return sameKind.length === 1 ? `${flat} ${word}` : `${flat} ${word} (${formatMonth("BN", message.month)})`;
}

export function digestButtons(digest: Digest, settings: ReminderSettings): DigestButton[][] {
  const rows: DigestButton[][] = [];

  for (const block of tenantBlocks(digest)) {
    for (const message of block.messages) {
      const name = messageName(message, block.messages);
      rows.push([
        { text: `📲 ${name} মেসেজ পাঠান`, whatsapp: message.target },
        { text: `✅ ${name} মেসেজ পাঠালাম`, action: { type: "SENT", target: message.target } },
      ]);
    }
    if (block.toLetSign) {
      const tenant = block.toLetSign.tenant;
      rows.push([{ text: `🪧 ${tenant.flatCode} To-Let লাগালাম`, action: { type: "TO_LET_POSTED", tenancyId: tenant.id } }]);
    }
  }

  if (digest.electricityMissing) {
    rows.push([{ text: "⚡ আজ বিল আসেনি", action: { type: "HIDE_ELECTRICITY" } }]);
  }
  for (const due of digest.palliBidyutDue) {
    rows.push([
      { text: `✅ ${due.tenant.flatCode} বিদ্যুৎ বিল দিলাম`, action: { type: "PALLI_BIDYUT_PAID", billId: due.billId } },
    ]);
  }

  // Each "remind me later" button on its own row, so its words fit on a phone
  settings.snoozeOptions.forEach((option, index) => {
    rows.push([{ text: `⏰ ${snoozeLabel(option)} মনে করাও`, action: { type: "SNOOZE", index } }]);
  });
  return rows;
}
