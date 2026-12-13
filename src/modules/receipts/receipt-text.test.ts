import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatDay, formatMomentDay, formatMonth, formatTaka } from "./receipt-text";

describe("receipt formatting in Bangla", () => {
  it("writes money with Bangla digits and the Bangladeshi grouping", () => {
    assert.equal(formatTaka("BN", 8500), "৳ ৮,৫০০");
    assert.equal(formatTaka("BN", 108500), "৳ ১,০৮,৫০০");
  });

  it("writes days and months in Bangla", () => {
    assert.equal(formatDay("BN", "2026-12-13"), "১৩ ডিসেম্বর, ২০২৬");
    assert.equal(formatMonth("BN", "2026-12"), "ডিসেম্বর ২০২৬");
  });
});

describe("receipt formatting in English", () => {
  it("writes money as Tk with the Bangladeshi grouping", () => {
    assert.equal(formatTaka("EN", 8500), "Tk 8,500");
    assert.equal(formatTaka("EN", 108500), "Tk 1,08,500");
  });

  it("writes days and months in English", () => {
    assert.equal(formatDay("EN", "2026-12-13"), "13 December 2026");
    assert.equal(formatMonth("EN", "2026-12"), "December 2026");
  });

  it("shows a moment as its day in Bangladesh", () => {
    // 20:00 UTC on the 13th is already the 14th in Dhaka
    assert.equal(formatMomentDay("EN", new Date("2026-12-13T20:00:00Z")), "14 December 2026");
  });
});
