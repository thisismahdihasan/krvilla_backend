import type { TenantMessageKind } from "../../generated/prisma/enums";
import { daysBetween } from "../../lib/date-only";
import { formatDay, formatDayMonth, formatMonth, formatTaka } from "../receipts/receipt-text";
import { RENT_DUE_DAY } from "../rent-charges/rent-charges.rules";
import type { Digest } from "./reminders.digest";
import { type Debt, type TenantBlock, tenantBlocks } from "./reminders.digest-blocks";
import { banglaNumber } from "./reminders.rules";

// The words of the daily Telegram message, in Bangla. Each tenant shows once, with everything about them,
// and the work for the whole house comes last:
//
//   🏠 কে.আর ভিলা | আজকের কাজ
//   ১৩ ডিসেম্বর, ২০২৬
//
//   👤 1A — রহিম
//   💰 ভাড়া ও বিল বাকি: ৳ ৪,৫০০
//   📨 ১০ তারিখ পার হয়েছে। বকেয়া ভাড়ার মেসেজ পাঠান।
//   🚪 বাসা ছাড়বেন ১৯ ডিসেম্বর (আর ৬ দিন বাকি)।
//   🪧 এই ফ্ল্যাটের To-Let সাইন লাগান।
//
//   🏠 বাড়ির সাধারণ কাজ
//   ⚡ নভেম্বর ২০২৬ মাসের বিদ্যুৎ বিলের তথ্য এখনো যোগ করা হয়নি। ...
//
// The buttons are in reminders.digest-buttons.ts. Telegram shows <b>text</b> in bold, so names are escaped.

const taka = (amount: number) => formatTaka("BN", amount);

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// What the 📨 line asks to send, one per kind of message
function messageLabel(kind: TenantMessageKind, month: string): string {
  const monthText = formatMonth("BN", month);
  const labels: Record<TenantMessageKind, string> = {
    RENT_FIRST: `${monthText} মাসের বিল পাঠান`,
    RENT_REMINDER: `ভাড়া দেওয়ার কথা মনে করান (শেষ দিন ${banglaNumber(RENT_DUE_DAY)} তারিখ)`,
    RENT_OVERDUE: `${banglaNumber(RENT_DUE_DAY)} তারিখ পার হয়েছে। বকেয়া ভাড়ার মেসেজ পাঠান।`,
    ELECTRICITY_NEW: `বিদ্যুৎ বিল পাঠান (${monthText})`,
    ELECTRICITY_REMINDER: `বিদ্যুৎ বিল দেওয়ার কথা মনে করান (${monthText})`,
  };
  return labels[kind];
}

// This month's rent needs no month name; an older month and an electricity bill say which month
function debtLine(debt: Debt, thisMonth: string): string {
  if (debt.what === "ELECTRICITY") {
    return `💰 বিদ্যুৎ বিল (${formatMonth("BN", debt.month)}) বাকি: ${taka(debt.amount)}`;
  }
  const month = debt.month === thisMonth ? "" : `${formatMonth("BN", debt.month)} মাসের `;
  return `💰 ${month}ভাড়া ও বিল বাকি: ${taka(debt.amount)}`;
}

function moveOutLine(day: string, daysLeft: number): string {
  const dayText = formatDayMonth("BN", day);
  if (daysLeft < 0) return `🚪 বাসা ছাড়ার তারিখ ${dayText} পার হয়েছে। বাসা ছেড়ে থাকলে Mark as left চাপুন।`;
  if (daysLeft === 0) return "🚪 আজ বাসা ছাড়ার কথা।";
  return `🚪 বাসা ছাড়বেন ${dayText} (আর ${banglaNumber(daysLeft)} দিন বাকি)।`;
}

function tenantBlockLines(block: TenantBlock, thisMonth: string): string[] {
  const lines = [`<b>👤 ${block.tenant.flatCode} — ${escapeHtml(block.tenant.name)}</b>`];
  lines.push(...block.debts.map((debt) => debtLine(debt, thisMonth)));
  lines.push(...block.messages.map((message) => `📨 ${messageLabel(message.target.kind, message.month)}`));
  if (block.phone) lines.push(`📞 বকেয়া বিলের জন্য ফোন করুন: ${block.tenant.phone}`);
  if (block.moveOut) lines.push(moveOutLine(block.moveOut.day, block.moveOut.daysLeft));
  if (block.toLetSign) {
    // The move-out line already gives the day; without it the sign line says when the flat is free
    const freeOn = block.moveOut ? "" : `খালি হবে ${formatDayMonth("BN", block.toLetSign.day)}। `;
    lines.push(`🪧 ${freeOn}এই ফ্ল্যাটের To-Let সাইন লাগান।`);
  }
  return lines;
}

// B08: "আর ৩ দিন বাকি", "আজই শেষ দিন", or the warning once the date has passed
function palliBidyutDaysLeft(today: string, day: string): string {
  const left = daysBetween(today, day);
  if (left > 0) return `আর ${banglaNumber(left)} দিন বাকি`;
  if (left === 0) return "আজই শেষ দিন";
  return "শেষ দিন পার হয়েছে, বিলম্ব মাশুল লাগতে পারে";
}

// The work for the whole house: press Generate, enter the electricity bills, pay Palli Bidyut.
// Each part is a few lines, with an empty line between parts.
function houseParts(digest: Digest): string[][] {
  const parts: string[][] = [];
  if (digest.generateMissing) {
    parts.push(["🧾 এই মাসের ভাড়ার হিসাব তৈরি করুন", "Generate টুল থেকে সবার ভাড়া ও মাসিক বিল তৈরি করুন।"]);
  }
  const missing = digest.electricityMissing;
  if (missing) {
    parts.push([
      `⚡ ${formatMonth("BN", missing.month)} মাসের বিদ্যুৎ বিলের তথ্য এখনো যোগ করা হয়নি।`,
      `ফ্ল্যাট: ${missing.tenants.map((tenant) => tenant.flatCode).sort().join(", ")}`,
      "কাগজের বিল এলে টাকার পরিমাণ ও পল্লী বিদ্যুতের শেষ তারিখ যোগ করুন।",
    ]);
  }
  if (digest.palliBidyutDue.length > 0) {
    const bills = digest.palliBidyutDue.flatMap((due) => [
      `• ফ্ল্যাট ${due.tenant.flatCode}`,
      ...(due.tenant.electricityBillId ? [`  বিল নং: ${escapeHtml(due.tenant.electricityBillId)}`] : []),
      `  জমা দিতে হবে: ${taka(due.amount)}`,
      `  শেষ দিন: ${formatDayMonth("BN", due.lastDate)} (${palliBidyutDaysLeft(digest.today, due.lastDate)})`,
    ]);
    parts.push(["⚡ পল্লী বিদ্যুতের বিল জমা দিন", ...bills]);
  }
  return parts;
}

export function digestText(digest: Digest): string {
  const thisMonth = digest.today.slice(0, 7);
  const lines = ["<b>🏠 কে.আর ভিলা | আজকের কাজ</b>", formatDay("BN", digest.today)];

  for (const block of tenantBlocks(digest)) {
    lines.push("", ...tenantBlockLines(block, thisMonth));
  }

  const parts = houseParts(digest);
  if (parts.length > 0) {
    lines.push("", "<b>🏠 বাড়ির সাধারণ কাজ</b>");
    parts.forEach((part, index) => lines.push(...(index === 0 ? [] : [""]), ...part));
  }
  return lines.join("\n");
}
