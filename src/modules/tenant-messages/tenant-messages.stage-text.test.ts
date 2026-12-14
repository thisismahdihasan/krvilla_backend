import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  electricityNewText,
  electricityReminderText,
  rentLastDayLine,
  rentOverdueText,
  rentReminderText,
} from "./tenant-messages.stage-text";

const karim = { nameEn: "Karim", nameBn: "করিম", gender: "MALE" as const, flatCode: "2A" };
const salma = { nameEn: "Salma", nameBn: "সালমা", gender: "FEMALE" as const, flatCode: "3B" };
const items = [
  { type: "RENT" as const, month: "2026-12", amount: 8500 },
  { type: "WASTE" as const, month: "2026-12", amount: 100 },
  { type: "WIFI" as const, month: "2026-12", amount: 500 },
];

describe("rentReminderText", () => {
  it("writes the 8th reminder in Bangla with the days left", () => {
    assert.equal(
      rentReminderText("BN", karim, "2026-12", items, 9100, "2026-12-10", "2026-12-08"),
      [
        "*কে.আর ভিলা*",
        "আসসালামু আলাইকুম, করিম ভাই।",
        "",
        "ডিসেম্বর ২০২৬ | ফ্ল্যাট 2A",
        "",
        "এই মাসের বিলটা একটু মনে করিয়ে দিচ্ছি।",
        "",
        "বাসা ভাড়া: ৳ ৮,৫০০",
        "ময়লার বিল: ৳ ১০০",
        "ওয়াইফাই বিল: ৳ ৫০০",
        "━━━━━━━━━━",
        "*মোট বাকি: ৳ ৯,১০০*",
        "",
        "বিল দেওয়ার শেষ দিন ১০ ডিসেম্বর। আর ২ দিন বাকি।",
        "",
        "ধন্যবাদ।",
        "কে.আর ভিলা | 01880230924",
      ].join("\n"),
    );
  });

  it("writes the English reminder, with 'day' for one day left", () => {
    const text = rentReminderText("EN", karim, "2026-12", items, 9100, "2026-12-10", "2026-12-09");
    assert.ok(text.includes("Just a quick reminder about this month's bill."));
    assert.ok(text.includes("*Total due: Tk 9,100*"));
    assert.ok(text.includes("Payment is due by 10 December, with 1 day left."));
    assert.ok(!text.includes("already paid"));
  });
});

describe("rentLastDayLine", () => {
  it("says today on the last day itself", () => {
    assert.equal(rentLastDayLine("BN", "2026-12-10", "2026-12-10"), "আজ ১০ ডিসেম্বর, বিল দেওয়ার শেষ দিন।");
    assert.equal(rentLastDayLine("EN", "2026-12-10", "2026-12-10"), "Today, 10 December, is the last day to pay.");
  });

  it("counts the days in English with 'days' for more than one", () => {
    assert.equal(rentLastDayLine("EN", "2026-12-10", "2026-12-08"), "Payment is due by 10 December, with 2 days left.");
  });

  it("asks to pay soon once the last day has passed", () => {
    assert.equal(rentLastDayLine("EN", "2026-12-10", "2026-12-11"), "Please make the payment as soon as possible.");
  });
});

describe("rentOverdueText", () => {
  it("writes the 13th message in Bangla, polite but firm, with আপু for a woman", () => {
    assert.equal(
      rentOverdueText("BN", salma, "2026-12", items.slice(0, 1), 8500, "2026-12-10"),
      [
        "*কে.আর ভিলা*",
        "আসসালামু আলাইকুম, সালমা আপু।",
        "",
        "ডিসেম্বর ২০২৬ | ফ্ল্যাট 3B",
        "",
        "বিল দেওয়ার শেষ দিন ছিল ১০ ডিসেম্বর। এখনো বিলটা বাকি আছে।",
        "",
        "বাসা ভাড়া: ৳ ৮,৫০০",
        "━━━━━━━━━━",
        "*মোট বাকি: ৳ ৮,৫০০*",
        "",
        "বিলটা আর দেরি না করে দিয়ে দেবেন। কোনো অসুবিধা থাকলে আমাকে জানাবেন।",
        "",
        "ধন্যবাদ।",
        "কে.আর ভিলা | 01880230924",
      ].join("\n"),
    );
  });

  it("writes the English overdue message", () => {
    const text = rentOverdueText("EN", salma, "2026-12", items, 9100, "2026-12-10");
    assert.ok(text.includes("Dear Salma,"));
    assert.ok(text.includes("Your bill was due on 10 December and is still unpaid."));
    assert.ok(text.includes("*Total due: Tk 9,100*"));
    assert.ok(
      text.includes("Please make the payment without further delay. If you're having any difficulties, please let me know."),
    );
  });
});

describe("electricityNewText", () => {
  it("shows the tenant's last day, never Palli Bidyut's", () => {
    assert.equal(
      electricityNewText("BN", karim, "2026-11", 1100, "2027-01-03", "2026-12-20"),
      [
        "*কে.আর ভিলা*",
        "আসসালামু আলাইকুম, করিম ভাই।",
        "",
        "নভেম্বর ২০২৬ | ফ্ল্যাট 2A",
        "",
        "বিদ্যুৎ বিল এসেছে।",
        "",
        "*বিদ্যুৎ বিল: ৳ ১,১০০*",
        "*দেওয়ার শেষ দিন: ৩ জানুয়ারি*",
        "",
        "এর মধ্যে বিলটা দিয়ে দেবেন, যাতে পল্লী বিদ্যুতের বিলম্ব মাশুল না লাগে।",
        "",
        "ধন্যবাদ।",
        "কে.আর ভিলা | 01880230924",
      ].join("\n"),
    );
  });

  it("asks to pay soon, with no deadline, when the bill was entered after the tenant's last day", () => {
    const text = electricityNewText("EN", karim, "2026-11", 1100, "2027-01-03", "2027-01-04");
    assert.ok(text.includes("*Electricity bill: Tk 1,100*\n\nPlease make the payment as soon as possible.\n"));
    assert.ok(!text.includes("deadline"));
    assert.ok(!text.includes("late fee"));
  });

  it("writes the English deadline lines", () => {
    const text = electricityNewText("EN", karim, "2026-11", 1100, "2027-01-03", "2026-12-20");
    assert.ok(text.includes("Your electricity bill is ready."));
    assert.ok(
      text.includes(
        "*Payment deadline: 3 January*\n\nPlease pay by this date to avoid any late fees from Palli Bidyut.",
      ),
    );
  });
});

describe("electricityReminderText", () => {
  it("writes the reminder with the bill's month and the days left", () => {
    assert.equal(
      electricityReminderText("BN", karim, "2026-11", 1100, "2027-01-03", "2027-01-01"),
      [
        "*কে.আর ভিলা*",
        "আসসালামু আলাইকুম, করিম ভাই।",
        "",
        "ফ্ল্যাট 2A-এর বিদ্যুৎ বিলটা একটু মনে করিয়ে দিচ্ছি।",
        "",
        "*বিদ্যুৎ বিল (নভেম্বর ২০২৬): ৳ ১,১০০*",
        "*দেওয়ার শেষ দিন: ৩ জানুয়ারি*",
        "",
        "আর ২ দিন বাকি। এর মধ্যে বিলটা দিয়ে দেবেন, যাতে পল্লী বিদ্যুতের বিলম্ব মাশুল না লাগে।",
        "",
        "ধন্যবাদ।",
        "কে.আর ভিলা | 01880230924",
      ].join("\n"),
    );
  });

  it("says today on the last day, and only 'pay soon' after it", () => {
    const today = electricityReminderText("BN", karim, "2026-11", 1100, "2027-01-03", "2027-01-03");
    assert.ok(today.includes("\nআজই বিল দেওয়ার শেষ দিন। আজকের মধ্যে বিলটা দিয়ে দেবেন।\n"));
    const late = electricityReminderText("EN", karim, "2026-11", 1100, "2027-01-03", "2027-01-04");
    assert.ok(late.includes("*Electricity (November 2026): Tk 1,100*\n\nPlease make the payment as soon as possible.\n"));
  });

  it("writes the English countdown, with 'is 1 day' for one day", () => {
    const text = electricityReminderText("EN", karim, "2026-11", 1100, "2027-01-03", "2027-01-02");
    assert.ok(text.includes("Just a quick reminder about the electricity bill for Flat 2A."));
    assert.ok(text.includes("There is 1 day left to pay. Please pay on time to avoid any late fees from Palli Bidyut."));
  });
});
