import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDigest, type DigestBill, type DigestData, type DigestTenant, isDigestEmpty } from "./reminders.digest";
import { digestButtons } from "./reminders.digest-buttons";
import { digestText } from "./reminders.digest-text";
import { DEFAULT_SNOOZE_OPTIONS, type ReminderSettings } from "./reminders.rules";
import { buildMonthSummary, monthSummaryText } from "./reminders.summary";

const settings: ReminderSettings = {
  digestHour: 9,
  snoozeOptions: DEFAULT_SNOOZE_OPTIONS,
  rentLastDay: 8,
  rentReminderDaysBefore: 2,
  rentOverdueDaysAfter: 3,
  rentPhoneDaysAfter: 5,
  electricityTenantDaysBefore: 2,
  electricityReminderDaysBefore: 2,
};

const karim: DigestTenant = {
  id: "karim",
  name: "করিম",
  phone: "01712345678",
  flatCode: "2A",
  status: "ACTIVE",
  meterType: "POSTPAID",
  moveInDate: new Date("2026-01-01"),
  moveOutDate: null,
  toLetPosted: false,
  electricityBillId: "55021",
};

const decemberRent = { tenancyId: "karim", month: "2026-12", lastDay: "2026-12-08", amountDue: 8500, payments: [] };
const decemberWaste: DigestBill = {
  id: "waste-dec",
  tenancyId: "karim",
  type: "WASTE",
  month: "2026-12",
  amount: 100,
  payments: [],
  palliBidyutLastDate: null,
  paidToPalliBidyutOn: null,
};
const novemberElectricity: DigestBill = {
  ...decemberWaste,
  id: "elec-nov",
  type: "ELECTRICITY",
  month: "2026-11",
  amount: 1100,
  palliBidyutLastDate: "2027-01-05",
};

function data(overrides: Partial<DigestData> = {}): DigestData {
  return {
    tenants: [karim],
    charges: [decemberRent],
    bills: [decemberWaste],
    sends: [],
    hasChargesThisMonth: true,
    ...overrides,
  };
}

describe("buildDigest: rent", () => {
  it("offers the month's bill with rent and waste together on the 1st", () => {
    const digest = buildDigest(data(), settings, "2026-12-01", false);
    assert.equal(digest.messages.length, 1);
    assert.deepEqual(digest.messages[0]?.target, { kind: "RENT_FIRST", tenancyId: "karim", month: "2026-12" });
    assert.equal(digest.messages[0]?.amount, 8600);
  });

  it("does not offer a message that was marked as sent", () => {
    const sends = [{ tenancyId: "karim", kind: "RENT_FIRST" as const, month: "2026-12", sentOn: "2026-12-01" }];
    assert.equal(buildDigest(data({ sends }), settings, "2026-12-03", false).messages.length, 0);
  });

  it("offers nothing to a tenant who has paid", () => {
    const paid = { ...decemberRent, payments: [{ amount: 8500, voidedAt: null }] };
    const paidWaste = { ...decemberWaste, payments: [{ voidedAt: null }] };
    const digest = buildDigest(data({ charges: [paid], bills: [paidWaste] }), settings, "2026-12-08", false);
    assert.ok(isDigestEmpty(digest));
  });

  it("offers the reminder from 2 days before the last day (the 6th)", () => {
    const kind = (today: string) => buildDigest(data(), settings, today, false).messages[0]?.target.kind;
    assert.equal(kind("2026-12-05"), "RENT_FIRST");
    assert.equal(kind("2026-12-06"), "RENT_REMINDER");
    assert.equal(kind("2026-12-08"), "RENT_REMINDER");
  });

  it("lists unpaid rent after the last day and offers the overdue message on the 11th", () => {
    const digest = buildDigest(data(), settings, "2026-12-11", false);
    assert.equal(digest.unpaidRent[0]?.amount, 8600);
    assert.equal(digest.messages[0]?.target.kind, "RENT_OVERDUE");
    assert.equal(digest.messages[0]?.rentLastDay, 8);
  });

  it("keeps the last day the month's bill gave, even after the setting changed", () => {
    const toldTenth = { ...decemberRent, lastDay: "2026-12-10" };
    const kind = (today: string) =>
      buildDigest(data({ charges: [toldTenth] }), settings, today, false).messages[0]?.target.kind;
    assert.equal(kind("2026-12-09"), "RENT_REMINDER");
    assert.equal(kind("2026-12-13"), "RENT_OVERDUE");
    assert.equal(buildDigest(data({ charges: [toldTenth] }), settings, "2026-12-15", false).phoneCalls.length, 1);
  });

  it("skips the reminder when the last day is the 3rd, and offers the bill until then", () => {
    const early = { ...decemberRent, lastDay: "2026-12-03" };
    const kind = (today: string) =>
      buildDigest(data({ charges: [early] }), settings, today, false).messages[0]?.target.kind;
    assert.equal(kind("2026-12-03"), "RENT_FIRST");
    assert.equal(kind("2026-12-05"), undefined);
    assert.equal(kind("2026-12-06"), "RENT_OVERDUE");
  });

  it("says to phone from 5 days after the last day (the 13th), with no more messages", () => {
    const digest = buildDigest(data(), settings, "2026-12-13", false);
    assert.equal(digest.messages.length, 0);
    assert.equal(digest.unpaidRent.length, 0);
    assert.deepEqual(digest.phoneCalls.map((call) => [call.what, call.month, call.amount]), [["RENT", "2026-12", 8600]]);
  });

  it("reminds to press Generate when this month has no rent yet", () => {
    assert.equal(buildDigest(data({ charges: [], hasChargesThisMonth: false }), settings, "2026-12-01", false).generateMissing, true);
  });
});

describe("buildDigest: electricity", () => {
  it("asks for last month's bill from the 15th until it is entered, unless hidden for today", () => {
    const paid = { ...decemberRent, payments: [{ amount: 8500, voidedAt: null }] };
    const base = data({ charges: [paid], bills: [] });
    assert.equal(buildDigest(base, settings, "2026-12-14", false).electricityMissing, null);
    assert.deepEqual(buildDigest(base, settings, "2026-12-15", false).electricityMissing?.month, "2026-11");
    assert.equal(buildDigest(base, settings, "2026-12-15", true).electricityMissing, null);
    const entered = data({ charges: [paid], bills: [novemberElectricity] });
    assert.equal(buildDigest(entered, settings, "2026-12-20", false).electricityMissing, null);
  });

  it("offers the bill's message, then the reminder, then a phone call after the tenant's last day", () => {
    const bills = [novemberElectricity];
    const newSent = [{ tenancyId: "karim", kind: "ELECTRICITY_NEW" as const, month: "2026-11", sentOn: "2026-12-20" }];
    const kinds = (today: string, sends = newSent) =>
      buildDigest(data({ charges: [], bills, sends }), settings, today, false).messages.map((m) => m.target.kind);

    assert.deepEqual(kinds("2026-12-20", []), ["ELECTRICITY_NEW"]);
    assert.deepEqual(kinds("2026-12-31"), []);
    assert.deepEqual(kinds("2027-01-01"), ["ELECTRICITY_REMINDER"]);
    const late = buildDigest(data({ charges: [], bills, sends: newSent }), settings, "2027-01-04", false);
    assert.deepEqual(late.phoneCalls.map((call) => call.what), ["ELECTRICITY"]);
  });

  it("reminds us to pay Palli Bidyut once the tenant paid, until we press জমা দিয়েছি", () => {
    const tenantPaid = { ...novemberElectricity, payments: [{ voidedAt: null }] };
    const digest = buildDigest(data({ charges: [], bills: [tenantPaid] }), settings, "2026-12-22", false);
    assert.equal(digest.palliBidyutDue[0]?.billId, "elec-nov");
    const done = { ...tenantPaid, paidToPalliBidyutOn: "2026-12-23" };
    assert.equal(buildDigest(data({ charges: [], bills: [done] }), settings, "2026-12-24", false).palliBidyutDue.length, 0);
  });
});

describe("buildDigest: move-out", () => {
  it("warns 7 days before, and asks for the to-let sign up to 30 days before", () => {
    const leaving = { ...karim, moveOutDate: new Date("2027-01-10") };
    const paid = { ...decemberRent, payments: [{ amount: 8500, voidedAt: null }] };
    const base = { tenants: [leaving], charges: [paid], bills: [] };
    assert.equal(buildDigest(data(base), settings, "2026-12-14", false).toLetSigns.length, 1);
    assert.equal(buildDigest(data(base), settings, "2026-12-14", false).moveOuts.length, 0);
    assert.equal(buildDigest(data(base), settings, "2027-01-04", false).moveOuts[0]?.daysLeft, 6);
  });
});

const buttonTexts = (digest: ReturnType<typeof buildDigest>) =>
  digestButtons(digest, settings).map((row) => row.map((button) => button.text));

describe("digest words", () => {
  it("shows the tenant once, with the amount, the message to send and its buttons", () => {
    const digest = buildDigest(data(), settings, "2026-12-08", false);
    assert.equal(
      digestText(digest),
      [
        "<b>🏠 কে.আর ভিলা | আজকের কাজ</b>",
        "৮ ডিসেম্বর, ২০২৬",
        "",
        "<b>👤 2A — করিম</b>",
        "💰 ভাড়া ও বিল বাকি: ৳ ৮,৬০০",
        "📨 ভাড়া দেওয়ার কথা মনে করান (শেষ দিন ৮ তারিখ)",
      ].join("\n"),
    );
    assert.deepEqual(buttonTexts(digest), [
      ["📲 2A মেসেজ পাঠান", "✅ 2A মেসেজ পাঠালাম"],
      ["⏰ ১ ঘণ্টা পর মনে করাও"],
      ["⏰ বিকাল ৪টায় মনে করাও"],
    ]);
  });

  it("on the 11th gives the unpaid amount once, not again in its own list", () => {
    const text = digestText(buildDigest(data(), settings, "2026-12-11", false));
    assert.equal(text.match(/৮,৬০০/g)?.length, 1);
    assert.ok(text.includes("📨 ৮ তারিখ পার হয়েছে। বকেয়া ভাড়ার মেসেজ পাঠান।"));
  });

  it("names rent and electricity apart when one tenant has both messages on the same day", () => {
    const digest = buildDigest(data({ bills: [decemberWaste, novemberElectricity] }), settings, "2026-12-08", false);
    const text = digestText(digest);
    assert.ok(text.includes("💰 ভাড়া ও বিল বাকি: ৳ ৮,৬০০\n💰 বিদ্যুৎ বিল (নভেম্বর ২০২৬) বাকি: ৳ ১,১০০"));
    assert.ok(text.includes("📨 বিদ্যুৎ বিল পাঠান (নভেম্বর ২০২৬)"));
    assert.deepEqual(buttonTexts(digest).slice(0, 2), [
      ["📲 2A ভাড়ার মেসেজ পাঠান", "✅ 2A ভাড়ার মেসেজ পাঠালাম"],
      ["📲 2A বিদ্যুতের মেসেজ পাঠান", "✅ 2A বিদ্যুতের মেসেজ পাঠালাম"],
    ]);
  });

  it("puts the phone call, the move-out and the to-let sign under the tenant", () => {
    const leaving = { ...karim, moveOutDate: new Date("2026-12-19") };
    const digest = buildDigest(data({ tenants: [leaving] }), settings, "2026-12-15", false);
    const text = digestText(digest);
    assert.ok(
      text.includes(
        [
          "<b>👤 2A — করিম</b>",
          "💰 ভাড়া ও বিল বাকি: ৳ ৮,৬০০",
          "📞 বকেয়া বিলের জন্য ফোন করুন: 01712345678",
          "🚪 বাসা ছাড়বেন ১৯ ডিসেম্বর (আর ৪ দিন বাকি)।",
          "🪧 এই ফ্ল্যাটের To-Let সাইন লাগান।",
        ].join("\n"),
      ),
    );
    assert.deepEqual(buttonTexts(digest)[0], ["🪧 2A To-Let লাগালাম"]);
  });

  it("gives the free-from day on the to-let line when the move-out is further than 7 days away", () => {
    const leaving = { ...karim, moveOutDate: new Date("2027-01-10") };
    const paid = { ...decemberRent, payments: [{ amount: 8500, voidedAt: null }] };
    const base = { tenants: [leaving], charges: [paid], bills: [] };
    const text = digestText(buildDigest(data(base), settings, "2026-12-14", false));
    assert.ok(text.endsWith("<b>👤 2A — করিম</b>\n🪧 খালি হবে ১০ জানুয়ারি। এই ফ্ল্যাটের To-Let সাইন লাগান।"));
  });

  it("puts the work for the whole house last, under its own heading", () => {
    const digest = buildDigest(
      data({ charges: [], bills: [novemberElectricity], hasChargesThisMonth: false }),
      settings,
      "2026-12-15",
      false,
    );
    const text = digestText(digest);
    assert.ok(text.includes("<b>🏠 বাড়ির সাধারণ কাজ</b>\n🧾 এই মাসের ভাড়ার হিসাব তৈরি করুন\n"));
    assert.deepEqual(buttonTexts(digest).slice(0, 1), [["📲 2A মেসেজ পাঠান", "✅ 2A মেসেজ পাঠালাম"]]);
  });

  it("lists the Palli Bidyut bill with its number, amount and days left", () => {
    const paidByTenant = { ...novemberElectricity, payments: [{ voidedAt: null }] };
    const digest = buildDigest(data({ charges: [], bills: [paidByTenant] }), settings, "2027-01-02", false);
    assert.ok(
      digestText(digest).includes(
        [
          "⚡ পল্লী বিদ্যুতের বিল জমা দিন",
          "• ফ্ল্যাট 2A",
          "  বিল নং: 55021",
          "  জমা দিতে হবে: ৳ ১,১০০",
          "  শেষ দিন: ৫ জানুয়ারি (আর ৩ দিন বাকি)",
        ].join("\n"),
      ),
    );
    assert.deepEqual(buttonTexts(digest)[0], ["✅ 2A বিদ্যুৎ বিল দিলাম"]);
  });
});

describe("monthly summary", () => {
  it("counts the month's rent and bills, and who still owes", () => {
    const paid = { ...decemberRent, tenancyId: "salma", payments: [{ amount: 8500, voidedAt: null }] };
    const salma = { ...karim, id: "salma", name: "সালমা", flatCode: "3B" };
    const summary = buildMonthSummary("2026-12", [karim, salma], [decemberRent, paid], [decemberWaste]);
    assert.deepEqual(summary?.rent, { due: 17000, collected: 8500 });
    assert.deepEqual(summary?.bills, { due: 100, collected: 0 });
    assert.deepEqual(summary?.owing.map((row) => [row.tenant.flatCode, row.amount]), [["2A", 8600]]);
    const text = summary ? monthSummaryText(summary) : "";
    assert.ok(text.includes("<b>বাসা ভাড়া</b>\nমোট পাওনা: ৳ ১৭,০০০\nআদায় হয়েছে: ৳ ৮,৫০০"));
    assert.ok(text.includes("<b>💰 এখনো বাকি (১ জন)</b>\n• 2A — করিম: ৳ ৮,৬০০"));
  });

  it("sends nothing for a month with no rent", () => {
    assert.equal(buildMonthSummary("2026-11", [karim], [decemberRent], []), null);
  });
});
