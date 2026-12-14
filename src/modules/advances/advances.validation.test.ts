import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  adjustAdvanceBodySchema,
  fixAdvanceBodySchema,
  forfeitAdvanceBodySchema,
  recordAdvanceBodySchema,
  refundAdvanceBodySchema,
  voidSettlementBodySchema,
} from "./advances.validation";

describe("recordAdvanceBodySchema", () => {
  it("accepts an amount and a day", () => {
    assert.equal(recordAdvanceBodySchema.safeParse({ amount: 9000, receivedOn: "2027-01-01" }).success, true);
  });

  it("refuses an advance of zero taka", () => {
    assert.equal(recordAdvanceBodySchema.safeParse({ amount: 0, receivedOn: "2027-01-01" }).success, false);
  });
});

describe("fixAdvanceBodySchema", () => {
  it("needs a reason and at least one field to change", () => {
    assert.equal(fixAdvanceBodySchema.safeParse({ amount: 9000 }).success, false);
    assert.equal(fixAdvanceBodySchema.safeParse({ reason: "Typed wrong" }).success, false);
    assert.equal(fixAdvanceBodySchema.safeParse({ amount: 9000, reason: "Typed 900 instead of 9000" }).success, true);
  });
});

describe("adjustAdvanceBodySchema", () => {
  it("needs the month and leaves the receipt language to the tenant's language", () => {
    const result = adjustAdvanceBodySchema.safeParse({ month: "2027-03" });
    assert.equal(result.success, true);
    assert.equal(result.data?.receiptLanguage, undefined);
    assert.equal(adjustAdvanceBodySchema.safeParse({}).success, false);
  });

  it("allows giving back zero taka, but not a negative amount", () => {
    assert.equal(adjustAdvanceBodySchema.safeParse({ month: "2027-03", refundAmount: 0 }).success, true);
    assert.equal(adjustAdvanceBodySchema.safeParse({ month: "2027-03", refundAmount: -1 }).success, false);
  });
});

describe("forfeitAdvanceBodySchema", () => {
  it("needs a real reason", () => {
    assert.equal(forfeitAdvanceBodySchema.safeParse({ reason: " " }).success, false);
    assert.equal(forfeitAdvanceBodySchema.safeParse({ reason: "Left without notice" }).success, true);
  });
});

describe("refundAdvanceBodySchema", () => {
  it("accepts an empty body, which gives the whole advance back today", () => {
    assert.equal(refundAdvanceBodySchema.safeParse({}).success, true);
  });

  it("refuses giving back zero taka, which would be a forfeit", () => {
    assert.equal(refundAdvanceBodySchema.safeParse({ refundAmount: 0 }).success, false);
  });
});

describe("voidSettlementBodySchema", () => {
  it("needs a reason", () => {
    assert.equal(voidSettlementBodySchema.safeParse({}).success, false);
    assert.equal(voidSettlementBodySchema.safeParse({ reason: "Pressed forfeit on the wrong tenant" }).success, true);
  });
});
