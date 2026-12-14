import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDigest, type DigestBill, type DigestData, type DigestTenant, isDigestEmpty } from "./reminders.digest";
import { digestButtons, digestText } from "./reminders.digest-text";
import { DEFAULT_SNOOZE_OPTIONS, type ReminderSettings } from "./reminders.rules";
import { buildMonthSummary, monthSummaryText } from "./reminders.summary";

const settings: ReminderSettings = {
  digestHour: 9,
  snoozeOptions: DEFAULT_SNOOZE_OPTIONS,
  rentFirstDay: 1,
  rentReminderDay: 8,
  rentOverdueDay: 13,
  rentPhoneDay: 15,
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

const decemberRent = { tenancyId: "karim", month: "2026-12", amountDue: 8500, payments: [] };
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

  it("lists unpaid rent after the 10th and offers the 13th message", () => {
    const digest = buildDigest(data(), settings, "2026-12-13", false);
    assert.equal(digest.unpaidRent[0]?.amount, 8600);
    assert.equal(digest.messages[0]?.target.kind, "RENT_OVERDUE");
  });

  it("says to phone from the 15th, with no more messages", () => {
    const digest = buildDigest(data(), settings, "2026-12-15", false);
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

describe("digest words", () => {
  it("writes the message parts and one button row per message plus the snooze row", () => {
    const digest = buildDigest(data(), settings, "2026-12-08", false);
    const text = digestText(digest);
    assert.ok(text.includes("<b>📨 ভাড়াটিয়াকে মেসেজ পাঠান</b>"));
    assert.ok(text.includes("• 2A করিম: মনে করানো (শেষ তারিখ ১০), ৳ ৮,৬০০"));
    const rows = digestButtons(digest, settings);
    assert.deepEqual(
      rows.map((row) => row.map((button) => button.text)),
      [["📲 2A করিম", "✅ 2A পাঠিয়েছি"], ["⏰ ১ ঘণ্টা পর", "⏰ বিকাল ৪টায়"]],
    );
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
    assert.ok(summary && monthSummaryText(summary).includes("ভাড়া: আদায় ৳ ৮,৫০০ / মোট ৳ ১৭,০০০"));
  });

  it("sends nothing for a month with no rent", () => {
    assert.equal(buildMonthSummary("2026-11", [karim], [decemberRent], []), null);
  });
});
