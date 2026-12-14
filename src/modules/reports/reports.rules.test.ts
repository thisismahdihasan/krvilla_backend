import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError } from "../../lib/app-error";
import { dateFromDateOnly } from "../../lib/date-only";
import { addMonths, assertReportRange, buildIncomeReport, monthsFromTo } from "./reports.rules";

const day = dateFromDateOnly;

describe("month helpers", () => {
  it("moves across years both ways", () => {
    assert.equal(addMonths("2026-12", 1), "2027-01");
    assert.equal(addMonths("2026-12", -11), "2026-01");
    assert.equal(addMonths("2027-01", -1), "2026-12");
  });

  it("lists every month from the first to the last", () => {
    assert.deepEqual(monthsFromTo("2026-11", "2027-02"), ["2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("allows up to 24 months, first month not after the last", () => {
    assert.doesNotThrow(() => assertReportRange("2025-01", "2026-12"));
    assert.throws(() => assertReportRange("2024-12", "2026-12"), BadRequestError);
    assert.throws(() => assertReportRange("2027-01", "2026-12"), BadRequestError);
  });
});

describe("buildIncomeReport", () => {
  // Advance 9000 in January. March rent 8500 paid from the advance, 300 given back on 31 March
  // and 200 kept for a broken window.
  const report = buildIncomeReport(["2027-01", "2027-02", "2027-03"], {
    payments: [
      { paidOn: day("2027-01-05"), amount: 8500, source: "CASH" },
      { paidOn: day("2027-02-08"), amount: 5000, source: "BKASH" },
      { paidOn: day("2027-02-20"), amount: 3500, source: "NAGAD" },
      { paidOn: day("2027-03-31"), amount: 8500, source: "ADVANCE_ADJUSTMENT" },
    ],
    advancesReceived: [{ day: day("2027-01-01"), amount: 9000 }],
    refunds: [{ day: day("2027-03-31"), amount: 300 }],
    kept: [{ day: day("2027-03-31"), amount: 200 }],
    billPayments: [
      { paidOn: day("2027-02-10"), amount: 1350, source: "BKASH", type: "ELECTRICITY" },
      { paidOn: day("2027-02-10"), amount: 500, source: "CASH", type: "WIFI" },
      { paidOn: day("2027-03-02"), amount: 100, source: "CASH", type: "WASTE" },
    ],
  });

  it("lists the newest month first", () => {
    assert.deepEqual(
      report.months.map((row) => row.month),
      ["2027-03", "2027-02", "2027-01"],
    );
  });

  it("counts the advance as new money in the month it came", () => {
    const january = report.months[2];
    assert.equal(january?.advanceReceived, 9000);
    assert.equal(january?.totalReceived, 17500);
  });

  it("adds rent by how it was paid", () => {
    const february = report.months[1];
    assert.deepEqual(february?.rent, { cash: 0, bkash: 5000, nagad: 3500, total: 8500 });
  });

  it("shows rent paid from the advance on its own, not as new money, and the refund as money out", () => {
    const march = report.months[0];
    assert.equal(march?.advanceAdjusted, 8500);
    assert.equal(march?.rent.total, 0);
    assert.equal(march?.totalReceived, 0);
    assert.equal(march?.advanceRefunded, 300);
    assert.equal(march?.netReceived, -300);
  });

  it("shows the advance money we keep on its own line, not as new money", () => {
    const march = report.months[0];
    assert.equal(march?.advanceKept, 200);
    assert.equal(report.totals.advanceKept, 200);
    assert.equal(report.totals.totalReceived, 8500 + 8500 + 9000);
  });

  it("adds up the whole range without counting the advance twice", () => {
    assert.equal(report.totals.totalReceived, 8500 + 8500 + 9000);
    assert.equal(report.totals.advanceAdjusted, 8500);
    assert.equal(report.totals.netReceived, 8500 + 8500 + 9000 - 300);
  });

  it("shows a month with no money as zeros", () => {
    const empty = buildIncomeReport(["2027-04"], {
      payments: [],
      advancesReceived: [],
      refunds: [],
      kept: [],
      billPayments: [],
    });
    assert.equal(empty.months[0]?.netReceived, 0);
    assert.equal(empty.months[0]?.billsCollected.total, 0);
  });

  it("shows bills collected on their own line, by type and by how they were paid", () => {
    const february = report.months[1];
    assert.deepEqual(february?.billsCollected, {
      electricity: 1350,
      wifi: 500,
      waste: 0,
      total: 1850,
      paidBy: { cash: 500, bkash: 1350, nagad: 0 },
    });
  });

  it("does not add bills to the rent money", () => {
    const february = report.months[1];
    assert.equal(february?.totalReceived, 8500);
    assert.equal(report.totals.billsCollected.total, 1950);
    assert.equal(report.totals.billsCollected.paidBy.cash, 600);
  });
});
