import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { thisMonthInDhaka, todayInDhaka } from "./dhaka-time";

describe("todayInDhaka", () => {
  it("is already the next day in Dhaka at 19:00 UTC", () => {
    assert.equal(todayInDhaka(new Date("2026-12-31T19:00:00Z")), "2027-01-01");
  });

  it("is the same day in Dhaka in the UTC morning", () => {
    assert.equal(todayInDhaka(new Date("2026-12-13T08:00:00Z")), "2026-12-13");
  });
});

describe("thisMonthInDhaka", () => {
  it("moves to the new month at midnight in Dhaka", () => {
    assert.equal(thisMonthInDhaka(new Date("2026-11-30T18:30:00Z")), "2026-12");
  });
});
