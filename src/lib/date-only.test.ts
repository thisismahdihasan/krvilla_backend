import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError } from "./app-error";
import { assertNotAfterToday } from "./date-only";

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
