import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError } from "../../lib/app-error";
import {
  assertValidSettings,
  DEFAULT_SNOOZE_OPTIONS,
  electricityStageOn,
  hourLabel,
  type ReminderSettings,
  rentDaysOf,
  rentStageOn,
  snoozeLabel,
  snoozeUntil,
  tenantDeadlineOf,
} from "./reminders.rules";

const defaults: ReminderSettings = {
  digestHour: 9,
  snoozeOptions: DEFAULT_SNOOZE_OPTIONS,
  rentLastDay: 8,
  rentReminderDaysBefore: 2,
  rentOverdueDaysAfter: 3,
  rentPhoneDaysAfter: 5,
  electricityTenantDaysBefore: 2,
  electricityReminderDaysBefore: 2,
};

describe("assertValidSettings", () => {
  it("accepts the default: last day 8, reminder 2 days before, overdue 3 and phone 5 days after", () => {
    assert.doesNotThrow(() => assertValidSettings(defaults));
  });

  it("accepts a last day from the 3rd to the 20th", () => {
    assert.doesNotThrow(() => assertValidSettings({ ...defaults, rentLastDay: 3 }));
    assert.doesNotThrow(() => assertValidSettings({ ...defaults, rentLastDay: 20 }));
  });

  it("refuses a last day outside 3-20, a phone call before the overdue message, or a phone day after the 28th", () => {
    assert.throws(() => assertValidSettings({ ...defaults, rentLastDay: 2 }), BadRequestError);
    assert.throws(() => assertValidSettings({ ...defaults, rentLastDay: 21 }), BadRequestError);
    assert.throws(() => assertValidSettings({ ...defaults, rentPhoneDaysAfter: 3 }), BadRequestError);
    assert.throws(() => assertValidSettings({ ...defaults, rentLastDay: 20, rentPhoneDaysAfter: 9 }), BadRequestError);
  });
});

describe("rentDaysOf", () => {
  it("counts the days from the month's last day", () => {
    assert.deepEqual(rentDaysOf(8, defaults), { lastDay: 8, reminderDay: 6, overdueDay: 11, phoneDay: 13 });
    assert.deepEqual(rentDaysOf(10, defaults), { lastDay: 10, reminderDay: 8, overdueDay: 13, phoneDay: 15 });
    assert.deepEqual(rentDaysOf(15, defaults), { lastDay: 15, reminderDay: 13, overdueDay: 18, phoneDay: 20 });
  });

  it("leaves the reminder out when it would fall on the 1st, the bill's own day", () => {
    assert.equal(rentDaysOf(3, defaults).reminderDay, null);
    assert.equal(rentDaysOf(4, defaults).reminderDay, 2);
  });
});

describe("rentStageOn", () => {
  const days = rentDaysOf(8, defaults);

  it("offers each message from its day until the next one starts", () => {
    assert.equal(rentStageOn(1, days), "RENT_FIRST");
    assert.equal(rentStageOn(5, days), "RENT_FIRST");
    assert.equal(rentStageOn(6, days), "RENT_REMINDER");
    assert.equal(rentStageOn(8, days), "RENT_REMINDER");
    assert.equal(rentStageOn(11, days), "RENT_OVERDUE");
    assert.equal(rentStageOn(12, days), "RENT_OVERDUE");
  });

  it("offers nothing between the last day and the overdue day, and nothing from the phone day", () => {
    assert.equal(rentStageOn(9, days), null);
    assert.equal(rentStageOn(10, days), null);
    assert.equal(rentStageOn(13, days), null);
    assert.equal(rentStageOn(28, days), null);
  });

  it("keeps offering the bill up to the last day when there is no reminder", () => {
    const early = rentDaysOf(3, defaults);
    assert.equal(rentStageOn(1, early), "RENT_FIRST");
    assert.equal(rentStageOn(3, early), "RENT_FIRST");
    assert.equal(rentStageOn(6, early), "RENT_OVERDUE");
    assert.equal(rentStageOn(8, early), null);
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
