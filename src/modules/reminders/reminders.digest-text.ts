import type { TenantMessageKind } from "../../generated/prisma/enums";
import { daysBetween } from "../../lib/date-only";
import { formatDay, formatDayMonth, formatMonth, formatTaka } from "../receipts/receipt-text";
import { RENT_DUE_DAY } from "../rent-charges/rent-charges.rules";
import type { ButtonAction, MessageTarget } from "../telegram/telegram.codes";
import type { Digest, DigestTenant } from "./reminders.digest";
import { banglaNumber, type ReminderSettings, snoozeLabel } from "./reminders.rules";

// The words of the daily Telegram message, in Bangla, one part per kind of work:
//
//   কে.আর ভিলা · আজকের কাজ
//   ১৪ ডিসেম্বর, ২০২৬
//
//   📨 ভাড়াটিয়াকে মেসেজ পাঠান
//   • 2A করিম: মনে করানো (শেষ তারিখ ১০), ৳ ৯,১০০
//   ...
//
// Under it, one row of buttons per thing to do: WhatsApp and "পাঠিয়েছি", "জমা দিয়েছি", and the snooze buttons.
// Telegram shows <b>text</b> in bold, so names are escaped.

export type DigestButton = { text: string; whatsapp: MessageTarget } | { text: string; action: ButtonAction };

const taka = (amount: number) => formatTaka("BN", amount);

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function who(tenant: DigestTenant): string {
  return `${tenant.flatCode} ${escapeHtml(tenant.name)}`;
}

function messageLabel(kind: TenantMessageKind, month: string): string {
  const labels: Record<TenantMessageKind, string> = {
    RENT_FIRST: `${formatMonth("BN", month)} মাসের বিল`,
    RENT_REMINDER: `মনে করানো (শেষ তারিখ ${banglaNumber(RENT_DUE_DAY)})`,
    RENT_OVERDUE: "সময় পার হওয়ার মেসেজ",
    ELECTRICITY_NEW: `বিদ্যুৎ বিল (${formatMonth("BN", month)})`,
    ELECTRICITY_REMINDER: `বিদ্যুৎ বিলের মনে করানো (${formatMonth("BN", month)})`,
  };
  return labels[kind];
}

// "আর ৩ দিন", "আজই শেষ দিন", "পার হয়ে গেছে"
function daysLeftText(today: string, day: string): string {
  const left = daysBetween(today, day);
  if (left > 0) return `আর ${banglaNumber(left)} দিন`;
  if (left === 0) return "আজই শেষ দিন";
  return "পার হয়ে গেছে, বিলম্ব মাশুল লাগতে পারে";
}

function section(title: string, lines: string[]): string[] {
  return lines.length === 0 ? [] : ["", `<b>${title}</b>`, ...lines];
}

export function digestText(digest: Digest): string {
  const { today } = digest;
  const lines = [`<b>কে.আর ভিলা</b> · আজকের কাজ`, formatDay("BN", today)];

  lines.push(
    ...section("🧾 এই মাসের ভাড়া তৈরি হয়নি", digest.generateMissing ? ["Generate চাপুন: POST /api/v1/rent-charges/generate"] : []),
  );

  const messageLines = digest.messages.map(
    (message) => `• ${who(message.tenant)}: ${messageLabel(message.target.kind, message.month)}, ${taka(message.amount)}`,
  );
  if (messageLines.length > 0) messageLines.push("WhatsApp চেপে পাঠান, তারপর ✅ পাঠিয়েছি চাপুন।");
  lines.push(...section("📨 ভাড়াটিয়াকে মেসেজ পাঠান", messageLines));

  lines.push(
    ...section(
      "📞 ফোন করুন (মেসেজ আর নয়)",
      digest.phoneCalls.map((call) => {
        const what = call.what === "RENT" ? "ভাড়া ও বিল" : "বিদ্যুৎ বিল";
        return `• ${who(call.tenant)}, ${call.tenant.phone}: ${formatMonth("BN", call.month)} এর ${what} ${taka(call.amount)}`;
      }),
    ),
  );

  lines.push(...section("💰 এই মাসের ভাড়া বাকি", digest.unpaidRent.map((rent) => `• ${who(rent.tenant)}: ${taka(rent.amount)}`)));

  const missing = digest.electricityMissing;
  lines.push(
    ...section(
      "⚡ বিদ্যুৎ বিল এখনো দেওয়া হয়নি",
      missing
        ? [
            `${formatMonth("BN", missing.month)} মাসের বিল: ${missing.tenants.map((tenant) => tenant.flatCode).join(", ")}`,
            "বিল এলে টাকা আর পল্লী বিদ্যুতের শেষ তারিখ দিন।",
          ]
        : [],
    ),
  );

  lines.push(
    ...section(
      "🏦 পল্লী বিদ্যুৎ-এ জমা দিন",
      digest.palliBidyutDue.map((due) => {
        const billNumber = due.tenant.electricityBillId ? ` (বিল নং ${escapeHtml(due.tenant.electricityBillId)})` : "";
        const lastDay = formatDayMonth("BN", due.lastDate);
        return `• ${due.tenant.flatCode}${billNumber}: ${taka(due.amount)}, শেষ তারিখ ${lastDay}, ${daysLeftText(today, due.lastDate)}`;
      }),
    ),
  );

  lines.push(
    ...section(
      "🚪 বাসা ছাড়া",
      digest.moveOuts.map((moveOut) => {
        const day = formatDayMonth("BN", moveOut.day);
        if (moveOut.daysLeft < 0) return `• ${who(moveOut.tenant)}: তারিখ (${day}) পার হয়েছে, Mark as left চাপুন`;
        if (moveOut.daysLeft === 0) return `• ${who(moveOut.tenant)}: আজ বাসা ছাড়বেন`;
        return `• ${who(moveOut.tenant)}: ${banglaNumber(moveOut.daysLeft)} দিন পর, ${day}`;
      }),
    ),
  );

  lines.push(
    ...section(
      "🪧 To-Let সাইন লাগান",
      digest.toLetSigns.map((sign) => `• ${sign.tenant.flatCode}: খালি হবে ${formatDayMonth("BN", sign.day)}`),
    ),
  );

  return lines.join("\n");
}

export function digestButtons(digest: Digest, settings: ReminderSettings): DigestButton[][] {
  const rows: DigestButton[][] = [];

  for (const message of digest.messages) {
    const flat = message.tenant.flatCode;
    rows.push([
      { text: `📲 ${flat} ${message.tenant.name}`, whatsapp: message.target },
      { text: `✅ ${flat} পাঠিয়েছি`, action: { type: "SENT", target: message.target } },
    ]);
  }
  if (digest.electricityMissing) {
    rows.push([{ text: "🕓 আজ বিল আসেনি", action: { type: "HIDE_ELECTRICITY" } }]);
  }
  for (const due of digest.palliBidyutDue) {
    rows.push([{ text: `✅ ${due.tenant.flatCode} জমা দিয়েছি`, action: { type: "PALLI_BIDYUT_PAID", billId: due.billId } }]);
  }
  for (const sign of digest.toLetSigns) {
    rows.push([{ text: `🪧 ${sign.tenant.flatCode} সাইন লাগিয়েছি`, action: { type: "TO_LET_POSTED", tenancyId: sign.tenant.id } }]);
  }

  const snooze = settings.snoozeOptions.map((option, index) => ({
    text: `⏰ ${snoozeLabel(option)}`,
    action: { type: "SNOOZE" as const, index },
  }));
  if (snooze.length > 0) rows.push(snooze);
  return rows;
}
