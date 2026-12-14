import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  electricityNewText,
  electricityReminderText,
  lastDayLines,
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
        "একটু মনে করিয়ে দিচ্ছি, ডিসেম্বর ২০২৬ মাসের বিল এখনো বাকি আছে, ফ্ল্যাট 2A:",
        "",
        "ভাড়া: ৳ ৮,৫০০",
        "ময়লার বিল: ৳ ১০০",
        "ওয়াইফাই: ৳ ৫০০",
        "━━━━━━━━━━",
        "*মোট: ৳ ৯,১০০*",
        "",
        "পরিশোধের শেষ তারিখ ১০ ডিসেম্বর, আর ২ দিন বাকি।",
        "ইতিমধ্যে পরিশোধ করে থাকলে মেসেজটি এড়িয়ে যান।",
        "ধন্যবাদ।",
        "কে.আর ভিলা, মোবাইল: ০১৮৮০২৩০৯২৪",
      ].join("\n"),
    );
  });

  it("writes the English reminder", () => {
    const text = rentReminderText("EN", karim, "2026-12", items, 9100, "2026-12-10", "2026-12-09");
    assert.ok(text.includes("A gentle reminder: the December 2026 bill is still unpaid, Flat 2A:"));
    assert.ok(text.includes("The last day to pay is 10 December, 1 day left."));
    assert.ok(text.includes("If you have already paid, please ignore this message."));
  });
});

describe("lastDayLines", () => {
  it("says today on the last day itself", () => {
    assert.deepEqual(lastDayLines("BN", "2026-12-10", "2026-12-10")[0], "পরিশোধের শেষ তারিখ আজ, ১০ ডিসেম্বর।");
  });

  it("asks to pay soon once the last day has passed", () => {
    assert.deepEqual(lastDayLines("EN", "2026-12-10", "2026-12-11"), ["Please pay as soon as you can."]);
  });

  it("adds the late fee warning only when asked (electricity), and never for rent", () => {
    assert.ok(!lastDayLines("BN", "2026-12-10", "2026-12-08").includes("এর পরে পরিশোধ করলে বিলম্ব মাশুল যোগ হতে পারে।"));
    assert.equal(lastDayLines("BN", "2026-12-10", "2026-12-08", true)[1], "এর পরে পরিশোধ করলে বিলম্ব মাশুল যোগ হতে পারে।");
  });
});

describe("rentOverdueText", () => {
  it("writes the 13th message in Bangla, polite but firm, with আপু for a woman", () => {
    assert.equal(
      rentOverdueText("BN", salma, "2026-12", items.slice(0, 1), 8500, "2026-12-10"),
      [
        "*কে.আর ভিলা*",
        "আসসালামু আলাইকুম, সালমা আপু।",
        "ডিসেম্বর ২০২৬ মাসের বিল পরিশোধের সময় (১০ ডিসেম্বর) পার হয়ে গেছে, ফ্ল্যাট 3B:",
        "",
        "ভাড়া: ৳ ৮,৫০০",
        "━━━━━━━━━━",
        "*মোট বাকি: ৳ ৮,৫০০*",
        "",
        "অনুগ্রহ করে দ্রুত পরিশোধ করুন। কোনো সমস্যা থাকলে আমাদের জানান।",
        "ধন্যবাদ।",
        "কে.আর ভিলা, মোবাইল: ০১৮৮০২৩০৯২৪",
      ].join("\n"),
    );
  });

  it("writes the English overdue message", () => {
    const text = rentOverdueText("EN", salma, "2026-12", items, 9100, "2026-12-10");
    assert.ok(text.includes("Dear Salma,"));
    assert.ok(text.includes("The time to pay the December 2026 bill (10 December) has passed, Flat 3B:"));
    assert.ok(text.includes("*Total due: Tk 9,100*"));
    assert.ok(text.includes("Please pay as soon as you can. If there is any problem, please let us know."));
  });
});

describe("electricityNewText", () => {
  it("shows the tenant's last day, never Palli Bidyut's", () => {
    const text = electricityNewText("BN", karim, "2026-11", 1100, "2027-01-03", "2026-12-20");
    assert.ok(text.includes("নভেম্বর ২০২৬ মাসের বিল, ফ্ল্যাট 2A:"));
    assert.ok(text.includes("বিদ্যুৎ বিল: ৳ ১,১০০"));
    assert.ok(
      text.includes(
        "পরিশোধের শেষ তারিখ ৩ জানুয়ারি। অনুগ্রহ করে এর মধ্যে পরিশোধ করুন।\nএর পরে পরিশোধ করলে বিলম্ব মাশুল যোগ হতে পারে।",
      ),
    );
  });

  it("asks to pay soon when the bill was entered after the tenant's last day", () => {
    const text = electricityNewText("EN", karim, "2026-11", 1100, "2027-01-03", "2027-01-04");
    assert.ok(text.includes("Please pay as soon as you can."));
    assert.ok(!text.includes("Please pay by"));
    assert.ok(!text.includes("late fee"));
  });

  it("writes the English pay-by line without 'the'", () => {
    const text = electricityNewText("EN", karim, "2026-11", 1100, "2027-01-03", "2026-12-20");
    assert.ok(text.includes("Please pay by 3 January.\nIf paid after this date, a late fee may be added."));
  });
});

describe("electricityReminderText", () => {
  it("writes the reminder with the bill's month and the days left", () => {
    assert.equal(
      electricityReminderText("BN", karim, "2026-11", 1100, "2027-01-03", "2027-01-01"),
      [
        "*কে.আর ভিলা*",
        "আসসালামু আলাইকুম, করিম ভাই।",
        "একটু মনে করিয়ে দিচ্ছি, বিদ্যুৎ বিল এখনো বাকি আছে, ফ্ল্যাট 2A:",
        "",
        "*বিদ্যুৎ বিল (নভেম্বর ২০২৬): ৳ ১,১০০*",
        "",
        "পরিশোধের শেষ তারিখ ৩ জানুয়ারি, আর ২ দিন বাকি।",
        "এর পরে পরিশোধ করলে বিলম্ব মাশুল যোগ হতে পারে।",
        "ইতিমধ্যে পরিশোধ করে থাকলে মেসেজটি এড়িয়ে যান।",
        "ধন্যবাদ।",
        "কে.আর ভিলা, মোবাইল: ০১৮৮০২৩০৯২৪",
      ].join("\n"),
    );
  });
});
