import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { changeBillAmountBodySchema, enterElectricityBodySchema, payBillBodySchema } from "./utility-bills.validation";

function errorFields(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return result.error?.issues.map((issue) => issue.path.join(".")) ?? [];
}

describe("payBillBodySchema", () => {
  it("accepts cash with no amount, because a bill is always paid in full", () => {
    assert.equal(payBillBodySchema.safeParse({ source: "CASH" }).success, true);
  });

  it("saves a bKash TrxID in capital letters", () => {
    const result = payBillBodySchema.safeParse({ source: "BKASH", transactionRef: " 9a7b6c5d4e " });
    assert.equal(result.data?.transactionRef, "9A7B6C5D4E");
  });

  it("refuses a TrxID on a cash payment", () => {
    assert.deepEqual(errorFields(payBillBodySchema.safeParse({ source: "CASH", transactionRef: "9A7B6C5D4E" })), [
      "transactionRef",
    ]);
  });

  it("refuses paying a bill from the advance", () => {
    assert.deepEqual(errorFields(payBillBodySchema.safeParse({ source: "ADVANCE_ADJUSTMENT" })), ["source"]);
  });
});

describe("enterElectricityBodySchema", () => {
  it("needs an amount of at least 1 taka", () => {
    const bill = { tenancyId: "t1", month: "2026-11", amount: 1350 };
    assert.equal(enterElectricityBodySchema.safeParse(bill).success, true);
    assert.deepEqual(errorFields(enterElectricityBodySchema.safeParse({ ...bill, amount: 0 })), ["amount"]);
  });
});

describe("changeBillAmountBodySchema", () => {
  it("allows 0 to cancel a wrong bill, and needs a reason", () => {
    assert.equal(changeBillAmountBodySchema.safeParse({ amount: 0, reason: "Entered for the wrong flat" }).success, true);
    assert.deepEqual(errorFields(changeBillAmountBodySchema.safeParse({ amount: 0, reason: " " })), ["reason"]);
  });
});
