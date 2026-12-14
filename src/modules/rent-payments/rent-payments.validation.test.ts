import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError } from "../../lib/app-error";
import { assertNotInFuture } from "./rent-payments.rules";
import { recordPaymentBodySchema, voidPaymentBodySchema } from "./rent-payments.validation";

const cashPayment = { rentChargeId: "charge-1", amount: 5000, source: "CASH" };

function errorFields(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return result.error?.issues.map((issue) => issue.path.join(".")) ?? [];
}

describe("recordPaymentBodySchema", () => {
  it("accepts a cash payment and leaves the receipt language to the tenant's language", () => {
    const result = recordPaymentBodySchema.safeParse(cashPayment);
    assert.equal(result.success, true);
    assert.equal(result.data?.receiptLanguage, undefined);
  });

  it("saves a bKash TrxID in capital letters", () => {
    const result = recordPaymentBodySchema.safeParse({ ...cashPayment, source: "BKASH", transactionRef: " 9a7b6c5d4e " });
    assert.equal(result.data?.transactionRef, "9A7B6C5D4E");
  });

  it("refuses a TrxID on a cash payment", () => {
    const result = recordPaymentBodySchema.safeParse({ ...cashPayment, transactionRef: "9A7B6C5D4E" });
    assert.deepEqual(errorFields(result), ["transactionRef"]);
  });

  it("refuses a TrxID with spaces or symbols", () => {
    const result = recordPaymentBodySchema.safeParse({ ...cashPayment, source: "BKASH", transactionRef: "9A7B-6C5D" });
    assert.deepEqual(errorFields(result), ["transactionRef"]);
  });

  it("refuses a payment of zero taka", () => {
    assert.deepEqual(errorFields(recordPaymentBodySchema.safeParse({ ...cashPayment, amount: 0 })), ["amount"]);
  });

  it("refuses advance adjustment, which only the Adjust from advance button makes", () => {
    const result = recordPaymentBodySchema.safeParse({ ...cashPayment, source: "ADVANCE_ADJUSTMENT" });
    assert.deepEqual(errorFields(result), ["source"]);
  });
});

describe("voidPaymentBodySchema", () => {
  it("needs a real reason", () => {
    assert.equal(voidPaymentBodySchema.safeParse({ reason: "  " }).success, false);
    assert.equal(voidPaymentBodySchema.safeParse({ reason: "Typed 8000 instead of 5000" }).success, true);
  });
});

describe("assertNotInFuture", () => {
  it("allows today and earlier days", () => {
    assert.doesNotThrow(() => assertNotInFuture("2026-12-13", "2026-12-13"));
    assert.doesNotThrow(() => assertNotInFuture("2026-11-30", "2026-12-13"));
  });

  it("refuses a day after today", () => {
    assert.throws(() => assertNotInFuture("2026-12-14", "2026-12-13"), BadRequestError);
  });
});
