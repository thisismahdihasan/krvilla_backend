import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError, ConflictError } from "../../lib/app-error";
import { dateFromDateOnly } from "../../lib/date-only";
import {
  assertAdvanceHeld,
  assertCanRecordAdvance,
  assertCanVoidSettlement,
  planAdjustment,
  planRefund,
} from "./advances.rules";

const refundDay = dateFromDateOnly("2027-03-31");

describe("planAdjustment", () => {
  it("pays the rent and gives the leftover back: advance 9000, rent 8500, 500 back", () => {
    const plan = planAdjustment(9000, 8500, { refundedOn: refundDay });
    assert.deepEqual(plan, { usedAmount: 8500, refund: { amount: 500, on: refundDay }, keptAmount: 0 });
  });

  it("uses the whole advance when it equals the rent, with nothing to give back", () => {
    const plan = planAdjustment(8500, 8500, { refundedOn: refundDay });
    assert.deepEqual(plan, { usedAmount: 8500, refund: null, keptAmount: 0 });
  });

  it("uses the whole advance when it is smaller, and the tenant still owes the rest", () => {
    const plan = planAdjustment(8000, 8500, { refundedOn: refundDay });
    assert.deepEqual(plan, { usedAmount: 8000, refund: null, keptAmount: 0 });
  });

  it("pays only what is left of a part-paid month", () => {
    const plan = planAdjustment(9000, 3000, { refundedOn: refundDay });
    assert.equal(plan.usedAmount, 3000);
    assert.equal(plan.refund?.amount, 6000);
  });

  it("keeps part of the leftover only with a note", () => {
    assert.throws(() => planAdjustment(9000, 8500, { refundAmount: 200, refundedOn: refundDay }), BadRequestError);
    const plan = planAdjustment(9000, 8500, { refundAmount: 200, refundedOn: refundDay, note: "Broken window" });
    assert.deepEqual(plan, { usedAmount: 8500, refund: { amount: 200, on: refundDay }, keptAmount: 300 });
  });

  it("keeps all of the leftover with a note, and then saves no refund", () => {
    const plan = planAdjustment(9000, 8500, { refundAmount: 0, refundedOn: refundDay, note: "Unpaid electricity" });
    assert.deepEqual(plan, { usedAmount: 8500, refund: null, keptAmount: 500 });
  });

  it("refuses giving back more than the leftover", () => {
    assert.throws(() => planAdjustment(9000, 8500, { refundAmount: 501, refundedOn: refundDay }), BadRequestError);
    assert.throws(() => planAdjustment(8000, 8500, { refundAmount: 1, refundedOn: refundDay }), BadRequestError);
  });

  it("refuses a month that is already fully paid", () => {
    assert.throws(() => planAdjustment(9000, 0, { refundedOn: refundDay }), ConflictError);
  });
});

describe("assertAdvanceHeld", () => {
  it("allows a HELD advance", () => {
    assert.doesNotThrow(() => assertAdvanceHeld("HELD"));
  });

  it("refuses an advance that was already adjusted, forfeited or refunded", () => {
    assert.throws(() => assertAdvanceHeld("ADJUSTED"), ConflictError);
    assert.throws(() => assertAdvanceHeld("FORFEITED"), ConflictError);
    assert.throws(() => assertAdvanceHeld("REFUNDED"), ConflictError);
  });
});

describe("assertCanRecordAdvance", () => {
  it("allows an ACTIVE main tenant", () => {
    assert.doesNotThrow(() => assertCanRecordAdvance({ status: "ACTIVE", mainTenancyId: null }));
  });

  it("refuses a sublet tenant, who pays the main tenant", () => {
    assert.throws(() => assertCanRecordAdvance({ status: "ACTIVE", mainTenancyId: "main-1" }), BadRequestError);
  });

  it("refuses a tenant who has left", () => {
    assert.throws(() => assertCanRecordAdvance({ status: "LEFT", mainTenancyId: null }), ConflictError);
  });
});

describe("planRefund", () => {
  it("gives the whole advance back when no amount is sent", () => {
    assert.deepEqual(planRefund(9000, {}), { refundAmount: 9000, keptAmount: 0 });
  });

  it("keeps part of the advance only with a note", () => {
    assert.throws(() => planRefund(9000, { refundAmount: 8500 }), BadRequestError);
    assert.deepEqual(planRefund(9000, { refundAmount: 8500, note: "Broken window" }), {
      refundAmount: 8500,
      keptAmount: 500,
    });
  });

  it("refuses giving back more than the advance", () => {
    assert.throws(() => planRefund(9000, { refundAmount: 9001 }), BadRequestError);
  });
});

describe("assertCanVoidSettlement", () => {
  it("voids a refund or a forfeit only when the advance has that status", () => {
    assert.doesNotThrow(() => assertCanVoidSettlement("REFUNDED", "REFUNDED"));
    assert.doesNotThrow(() => assertCanVoidSettlement("FORFEITED", "FORFEITED"));
    assert.throws(() => assertCanVoidSettlement("HELD", "REFUNDED"), ConflictError);
    assert.throws(() => assertCanVoidSettlement("REFUNDED", "FORFEITED"), ConflictError);
  });

  it("sends an adjustment to its rent payment instead", () => {
    assert.throws(() => assertCanVoidSettlement("ADJUSTED", "REFUNDED"), /Void its rent payment/);
  });
});
