import { dhakaDateTimeText } from "../../lib/dhaka-time";
import { escapeHtml } from "../reminders/reminders.digest-text";

// Short Telegram notes to the owner when a password changes, so a change nobody expected is seen at once.
// They never hold the password. They are sent by auth.notice.ts.

type Person = { name: string; role: string };

function roleText(role: string): string {
  return role === "SUPER_ADMIN" ? "সুপার অ্যাডমিন" : "অ্যাডমিন";
}

export function passwordChangedNotice(user: Person, now: Date = new Date()): string {
  return [
    "🔐 <b>পাসওয়ার্ড বদলানো হয়েছে</b>",
    `${escapeHtml(user.name)} (${roleText(user.role)}) নিজের পাসওয়ার্ড বদলেছেন।`,
    `সময়: ${dhakaDateTimeText(now)}`,
    "অন্য সব ফোন আর ব্রাউজার থেকে লগআউট হয়ে গেছে।",
    "আপনি বা আপনার কেউ না করে থাকলে এখনই দেখুন।",
  ].join("\n");
}

export function temporaryPasswordNotice(superAdmin: Person, admin: Person, now: Date = new Date()): string {
  return [
    "🔐 <b>অস্থায়ী পাসওয়ার্ড দেওয়া হয়েছে</b>",
    `${escapeHtml(superAdmin.name)} অ্যাডমিন ${escapeHtml(admin.name)}-কে একটি অস্থায়ী পাসওয়ার্ড দিয়েছেন।`,
    `সময়: ${dhakaDateTimeText(now)}`,
    "পরের লগইনে তাঁকে নিজের নতুন পাসওয়ার্ড বানাতে হবে।",
  ].join("\n");
}
