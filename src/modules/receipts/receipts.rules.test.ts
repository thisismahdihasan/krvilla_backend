import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { receiptAmounts, receiptNumber, receiptStamp } from "./receipts.rules";

const earlier = { id: "pay-a", amount: 3000, createdAt: new Date("2026-12-05T05:00:00Z"), voidedAt: null };
const thisOne = { id: "cmj4x8k2p0001qz4f7q2k9x", amount: 5000, createdAt: new Date("2026-12-13T06:00:00Z"), voidedAt: null };
const later = { id: "pay-c", amount: 500, createdAt: new Date("2026-12-20T06:00:00Z"), voidedAt: null };

describe("receiptNumber", () => {
  it("is KRV- and the last 8 characters of the payment id in capitals", () => {
    assert.equal(receiptNumber("cmj4x8k2p0001qz4f7q2k9x"), "KRV-4F7Q2K9X");
  });
});

describe("receiptAmounts", () => {
  it("shows what was paid before this payment, this payment and what is left", () => {
    assert.deepEqual(receiptAmounts(8500, [earlier, thisOne, later], thisOne.id), {
      paidBefore: 3000,
      paidNow: 5000,
      totalPaid: 8000,
      remaining: 500,
    });
  });

  it("does not count a voided earlier payment as paid before", () => {
    const voidedEarlier = { ...earlier, voidedAt: new Date("2026-12-06T05:00:00Z") };
    assert.equal(receiptAmounts(8500, [voidedEarlier, thisOne], thisOne.id).paidBefore, 0);
  });

  it("still shows the amount of a voided payment on its own receipt", () => {
    const voidedThisOne = { ...thisOne, voidedAt: new Date("2026-12-14T05:00:00Z") };
    assert.equal(receiptAmounts(8500, [earlier, voidedThisOne], thisOne.id).paidNow, 5000);
  });

  it("shows nothing left when the month is fully paid", () => {
    assert.equal(receiptAmounts(8000, [earlier, thisOne], thisOne.id).remaining, 0);
  });

  it("fails loudly when the payment is not in the list", () => {
    assert.throws(() => receiptAmounts(8500, [earlier], thisOne.id));
  });
});

describe("receiptStamp", () => {
  it("is paid when nothing was left after this payment", () => {
    assert.equal(receiptStamp(0, false), "PAID");
  });

  it("is partial when money was still due after this payment", () => {
    assert.equal(receiptStamp(500, false), "PARTIAL");
  });

  it("is cancelled for a voided payment, even one that paid the month in full", () => {
    assert.equal(receiptStamp(0, true), "CANCELLED");
    assert.equal(receiptStamp(500, true), "CANCELLED");
  });

  it("keeps an old partial receipt partial after a later payment finishes the month", () => {
    const amounts = receiptAmounts(8500, [earlier, thisOne, { ...later, amount: 500 }], earlier.id);
    assert.equal(receiptStamp(amounts.remaining, false), "PARTIAL");
  });
});
