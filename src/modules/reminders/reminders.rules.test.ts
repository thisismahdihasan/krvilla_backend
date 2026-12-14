import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError } from "../../lib/app-error";
import {
  assertValidSettings,
  DEFAULT_SNOOZE_OPTIONS,
  electricityStageOn,
  hourLabel,
  type ReminderSettings,
  rentStageOn,
  snoozeLabel,
  snoozeUntil,
  tenantDeadlineOf,
} from "./reminders.rules";

const defaults: ReminderSettings = {
  digestHour: 9,
  snoozeOptions: DEFAULT_SNOOZE_OPTIONS,
  rentFirstDay: 1,
  rentReminderDay: 8,
  rentOverdueDay: 13,
  rentPhoneDay: 15,
  electricityTenantDaysBefore: 2,
  electricityReminderDaysBefore: 2,
};

describe("assertValidSettings", () => {
  it("accepts the default days 1, 8, 13 and phone on the 15th", () => {
    assert.doesNotThrow(() => assertValidSettings(defaults));
  });

  it("refuses a reminder after the 10th, an overdue message before it, or a phone day before the overdue day", () => {
    assert.throws(() => assertValidSettings({ ...defaults, rentReminderDay: 11 }), BadRequestError);
    assert.throws(() => assertValidSettings({ ...defaults, rentOverdueDay: 10 }), BadRequestError);
    assert.throws(() => assertValidSettings({ ...defaults, rentPhoneDay: 13 }), BadRequestError);
    assert.throws(() => assertValidSettings({ ...defaults, rentFirstDay: 8 }), BadRequestError);
  });
});

describe("rentStageOn", () => {
  it("offers each message from its day until the next one starts", () => {
    assert.equal(rentStageOn(1, defaults), "RENT_FIRST");
    assert.equal(rentStageOn(7, defaults), "RENT_FIRST");
    assert.equal(rentStageOn(8, defaults), "RENT_REMINDER");
    assert.equal(rentStageOn(10, defaults), "RENT_REMINDER");
    assert.equal(rentStageOn(13, defaults), "RENT_OVERDUE");
    assert.equal(rentStageOn(14, defaults), "RENT_OVERDUE");
  });

  it("offers nothing on the 11th and 12th, and nothing from the phone day", () => {
    assert.equal(rentStageOn(11, defaults), null);
    assert.equal(rentStageOn(12, defaults), null);
    assert.equal(rentStageOn(15, defaults), null);
    assert.equal(rentStageOn(28, defaults), null);
  });
});

describe("tenantDeadlineOf", () => {
  it("is a few days before Palli Bidyut's last date", () => {
    assert.equal(tenantDeadlineOf("2027-01-05", 2), "2027-01-03");
    assert.equal(tenantDeadlineOf("2027-01-01", 2), "2026-12-30");
  });
});

describe("electricityStageOn", () => {
  const deadline = "2027-01-03";
  const notSent = { tenantDeadline: deadline, sentNewOn: null, reminderSent: false };

  it("offers the first message until it is sent", () => {
    assert.equal(electricityStageOn("2026-12-20", notSent, 2), "ELECTRICITY_NEW");
  });

  it("offers the reminder from 2 days before the tenant's last day", () => {
    const sent = { ...notSent, sentNewOn: "2026-12-20" };
    assert.equal(electricityStageOn("2026-12-31", sent, 2), null);
    assert.equal(electricityStageOn("2027-01-01", sent, 2), "ELECTRICITY_REMINDER");
    assert.equal(electricityStageOn("2027-01-03", { ...sent, reminderSent: true }, 2), null);
  });

  it("skips the reminder when the first message went out late, on or after the reminder day", () => {
    assert.equal(electricityStageOn("2027-01-02", { ...notSent, sentNewOn: "2027-01-01" }, 2), null);
  });

  it("says to phone after the tenant's last day", () => {
    assert.equal(electricityStageOn("2027-01-04", { ...notSent, sentNewOn: "2026-12-20" }, 2), "PHONE");
  });

  it("only offers the first message for a bill without Palli Bidyut's last date", () => {
    const noDate = { tenantDeadline: null, sentNewOn: null, reminderSent: false };
    assert.equal(electricityStageOn("2027-02-01", noDate, 2), "ELECTRICITY_NEW");
    assert.equal(electricityStageOn("2027-02-01", { ...noDate, sentNewOn: "2027-01-01" }, 2), null);
  });
});

describe("snooze", () => {
  it("writes the button words in Bangla", () => {
    assert.equal(snoozeLabel({ kind: "AFTER_HOURS", hours: 1 }), "১ ঘণ্টা পর");
    assert.equal(snoozeLabel({ kind: "AT_HOUR", hour: 16 }), "বিকাল ৪টায়");
    assert.equal(hourLabel(9), "সকাল ৯");
    assert.equal(hourLabel(12), "দুপুর ১২");
    assert.equal(hourLabel(21), "রাত ৯");
  });

  it("comes back after the hours, or at the hour today, or tomorrow if that hour has passed", () => {
    const now = new Date("2026-12-14T03:30:00.000Z"); // 9:30 in Dhaka
    assert.equal(snoozeUntil({ kind: "AFTER_HOURS", hours: 1 }, now, "2026-12-14", 9).toISOString(), "2026-12-14T04:30:00.000Z");
    assert.equal(snoozeUntil({ kind: "AT_HOUR", hour: 16 }, now, "2026-12-14", 9).toISOString(), "2026-12-14T10:00:00.000Z");
    assert.equal(snoozeUntil({ kind: "AT_HOUR", hour: 8 }, now, "2026-12-14", 9).toISOString(), "2026-12-15T02:00:00.000Z");
  });
});
