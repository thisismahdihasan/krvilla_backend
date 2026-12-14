import { expectOk } from "./api-client";
import { check, need, startArea, step } from "./scoreboard";
import type { IncomeAmounts, TestState } from "./test-state";

type KeptAdvance = { amount: number; status: string; note: string | null; tenancy: { id: string } };
type IncomeReport = { months: (IncomeAmounts & { month: string })[]; totals: IncomeAmounts; keptAdvances: KeptAdvance[] };

// The money this test moves this month, if every step passed:
// rent: Karim cash 5,000 (the voided 5,000 does not count) + bKash 3,500
// advances: Karim 9,000 + Rina 9,000 received; Rina's 8,000 rent paid from it, 700 given back, 300 kept
// (Karim's refund and forfeit were voided, so they do not count)
// bills: electricity 1,530 in cash (the voided bKash payment does not count) + Karim's waste 100 in cash
const EXPECTED_CHANGE: [string, (amounts: IncomeAmounts) => number, number][] = [
  ["rent cash", (row) => row.rent.cash, 5000],
  ["rent bKash", (row) => row.rent.bkash, 3500],
  ["rent Nagad", (row) => row.rent.nagad, 0],
  ["advance received", (row) => row.advanceReceived, 18000],
  ["advance adjusted (rent paid from advance)", (row) => row.advanceAdjusted, 8000],
  ["advance given back", (row) => row.advanceRefunded, 700],
  ["advance kept", (row) => row.advanceKept, 300],
  ["electricity collected", (row) => row.billsCollected.electricity, 1530],
  ["waste collected", (row) => row.billsCollected.waste, 100],
  ["wifi collected", (row) => row.billsCollected.wifi, 0],
  ["bills paid in cash", (row) => row.billsCollected.paidBy.cash, 1630],
  ["bills paid by bKash", (row) => row.billsCollected.paidBy.bkash, 0],
];

// Read once at the start, before the test changes anything, so the test works even if the month already had money
export async function readReportBefore(state: TestState) {
  await step("Read this month's income report before the test", async () => {
    state.reportBefore = await readThisMonth(state);
  });
}

// 9. The income report: every total adds up, and it shows exactly the money this test moved
export async function testIncomeReport(state: TestState) {
  startArea("9. Income report");
  let report: IncomeReport | null = null;

  await step("Every line of the report adds up", async () => {
    report = await readReport(state);
    for (const row of [...report.months, report.totals]) {
      checkAddsUp(row);
    }
    check(report.months[0]?.month === state.thisMonth, "The newest month should come first");
  });

  await step("The report shows exactly the money this test moved", async () => {
    const before = need(state.reportBefore, "the report before the test");
    const after = need(report, "the report").months[0];
    check(after !== undefined, "This month is missing from the report");
    const wrong = EXPECTED_CHANGE.filter(([, read, expected]) => read(after) - read(before) !== expected).map(
      ([name, read, expected]) => `${name} changed by ${read(after) - read(before)}, expected ${expected}`,
    );
    check(wrong.length === 0, wrong.join("; "));
  });

  await step("Rina's kept 300 is listed with its note", async () => {
    const rinaId = need(state.rinaId, "Rina");
    const kept = need(report, "the report").keptAdvances.find((advance) => advance.tenancy.id === rinaId);
    check(kept?.amount === 300 && kept.status === "ADJUSTED", "Rina's kept 300 is not listed");
    check(kept.note === "TEST kept 300 for cleaning", "The kept advance has the wrong note");
  });
}

// rent total = cash + bKash + Nagad; total received = rent + new advances; net = received - given back;
// bills total = electricity + wifi + waste = cash + bKash + Nagad
function checkAddsUp(row: IncomeAmounts) {
  const { rent, billsCollected: bills } = row;
  check(rent.total === rent.cash + rent.bkash + rent.nagad, "Rent total does not add up");
  check(row.totalReceived === rent.total + row.advanceReceived, "Total received does not add up");
  check(row.netReceived === row.totalReceived - row.advanceRefunded, "Net received does not add up");
  check(bills.total === bills.electricity + bills.wifi + bills.waste, "Bills total does not add up");
  check(bills.total === bills.paidBy.cash + bills.paidBy.bkash + bills.paidBy.nagad, "Bills by payment method do not add up");
}

async function readReport(state: TestState) {
  const response = await state.superAdmin.get<IncomeReport>(`/api/v1/reports/income?from=${state.thisMonth}&to=${state.thisMonth}`);
  expectOk(response, "Reading the income report");
  return response.body;
}

async function readThisMonth(state: TestState) {
  const month = (await readReport(state)).months[0];
  check(month !== undefined, "This month is missing from the report");
  return month;
}
