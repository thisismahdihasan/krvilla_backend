import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError } from "./app-error";
import { addDays, assertNotAfterToday, dayOfMonth, daysBetween } from "./date-only";

describe("assertNotAfterToday", () => {
  it("allows today and earlier days", () => {
    assert.doesNotThrow(() => assertNotAfterToday("The refund day", "2026-12-13", "2026-12-13"));
    assert.doesNotThrow(() => assertNotAfterToday("The refund day", "2026-01-31", "2026-12-13"));
  });

  it("refuses a day after today and names the day in the error", () => {
    assert.throws(() => assertNotAfterToday("The refund day", "2026-12-14", "2026-12-13"), /The refund day 2026-12-14/);
    assert.throws(() => assertNotAfterToday("The refund day", "2027-01-01", "2026-12-13"), BadRequestError);
  });
});

describe("addDays", () => {
  it("moves across the end of a month and a year", () => {
    assert.equal(addDays("2026-12-30", 3), "2027-01-02");
    assert.equal(addDays("2027-03-01", -1), "2027-02-28");
  });
});

describe("daysBetween", () => {
  it("counts whole days, negative when the second day is earlier", () => {
    assert.equal(daysBetween("2026-12-31", "2027-01-03"), 3);
    assert.equal(daysBetween("2027-01-03", "2027-01-01"), -2);
  });
});

describe("dayOfMonth", () => {
  it("reads the day of the month", () => {
    assert.equal(dayOfMonth("2026-12-08"), 8);
  });
});
