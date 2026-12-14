import { randomBytes, randomInt } from "node:crypto";
import { thisMonthInDhaka, todayInDhaka } from "../../lib/dhaka-time";
import { addMonths } from "../../modules/reports/reports.rules";
import type { ApiClient } from "./api-client";

// Everything the steps share: who is logged in, the test dates, and the ids that earlier steps created.
// An id stays null when the step that makes it failed; later steps that need it are then skipped.

export type IncomeAmounts = {
  rent: { cash: number; bkash: number; nagad: number; total: number };
  advanceReceived: number;
  totalReceived: number;
  advanceAdjusted: number;
  advanceRefunded: number;
  netReceived: number;
  advanceKept: number;
  billsCollected: {
    electricity: number;
    wifi: number;
    waste: number;
    total: number;
    paidBy: { cash: number; bkash: number; nagad: number };
  };
};

export type TestState = {
  superAdmin: ApiClient;
  admin: ApiClient | null;
  adminId: string | null;
  // Made up for this run only, never printed
  adminEmail: string;
  adminPassword: string;

  today: string;
  thisMonth: string;
  lastMonth: string;
  nextMonth: string;
  // Makes this run's names and numbers different from any earlier run
  runCode: string;

  floorId: string | null;
  flatAId: string | null;
  flatBId: string | null;

  // Main tenant of flat A: male, Bangla, wifi + waste, postpaid meter. Gets the sublet and the electricity bill.
  karimId: string | null;
  // Sublet tenant under Karim
  subletId: string | null;
  // Main tenant of flat B: female, English, waste only, prepaid meter. Moves out with the advance.
  rinaId: string | null;

  karimChargeId: string | null;
  rinaChargeId: string | null;
  karimWasteBillId: string | null;
  karimWifiBillId: string | null;
  electricityBillId: string | null;

  cashPaymentId: string | null;
  bkashPaymentId: string | null;
  bkashReceiptPath: string | null;
  voidedReceiptPath: string | null;

  // The income report for this month before the test changed anything
  reportBefore: IncomeAmounts | null;
};

export const TEST_NAME_PREFIX = "TEST";

export function newTestState(superAdmin: ApiClient): TestState {
  const thisMonth = thisMonthInDhaka();
  return {
    superAdmin,
    admin: null,
    adminId: null,
    adminEmail: `test-admin-${Date.now()}@example.com`,
    adminPassword: randomBytes(24).toString("base64url"),
    today: todayInDhaka(),
    thisMonth,
    lastMonth: addMonths(thisMonth, -1),
    nextMonth: addMonths(thisMonth, 1),
    runCode: String(randomInt(10_000_000, 99_999_999)),
    floorId: null,
    flatAId: null,
    flatBId: null,
    karimId: null,
    subletId: null,
    rinaId: null,
    karimChargeId: null,
    rinaChargeId: null,
    karimWasteBillId: null,
    karimWifiBillId: null,
    electricityBillId: null,
    cashPaymentId: null,
    bkashPaymentId: null,
    bkashReceiptPath: null,
    voidedReceiptPath: null,
    reportBefore: null,
  };
}
