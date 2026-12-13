import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError, ConflictError } from "../../lib/app-error";
import {
  assertCanDeleteTenancy,
  assertCanSubletUnder,
  assertNoActiveMainTenant,
  describeChanges,
  findBillProblems,
  findMoveOutProblems,
  pickLeaveDay,
  resolveBills,
} from "./tenancies.rules";

describe("resolveBills", () => {
  it("keeps the fee when the service is on", () => {
    const bills = resolveBills({ hasWifi: true, wifiFee: 500, hasWaste: true, wasteFee: 100 });
    assert.deepEqual(bills, { hasWifi: true, wifiFee: 500, hasWaste: true, wasteFee: 100 });
  });

  it("clears the fee when the service is off", () => {
    const bills = resolveBills({ hasWifi: false, wifiFee: 500, hasWaste: false, wasteFee: 100 });
    assert.deepEqual(bills, { hasWifi: false, wifiFee: null, hasWaste: false, wasteFee: null });
  });
});

describe("findBillProblems", () => {
  it("finds no problem when every service on has a fee", () => {
    assert.deepEqual(findBillProblems({ hasWifi: true, wifiFee: 500, hasWaste: false, wasteFee: null }), []);
  });

  it("needs a wifi fee when the tenant has wifi", () => {
    const problems = findBillProblems({ hasWifi: true, wifiFee: null, hasWaste: false, wasteFee: null });
    assert.deepEqual(
      problems.map((problem) => problem.field),
      ["wifiFee"],
    );
  });

  it("needs a waste fee when the tenant has a waste bill", () => {
    const problems = findBillProblems({ hasWifi: false, wifiFee: null, hasWaste: true, wasteFee: null });
    assert.deepEqual(
      problems.map((problem) => problem.field),
      ["wasteFee"],
    );
  });
});

describe("assertCanSubletUnder", () => {
  const activeMain = { flatId: "flat-1", status: "ACTIVE" as const, mainTenancyId: null };

  it("allows a sublet under the ACTIVE main tenant of the same flat", () => {
    assert.doesNotThrow(() => assertCanSubletUnder(activeMain, "flat-1"));
  });

  it("refuses a sublet in another flat", () => {
    assert.throws(() => assertCanSubletUnder(activeMain, "flat-2"), BadRequestError);
  });

  it("refuses a sublet under a main tenant who left", () => {
    assert.throws(() => assertCanSubletUnder({ ...activeMain, status: "LEFT" }, "flat-1"), ConflictError);
  });

  it("refuses a sublet under another sublet tenant", () => {
    assert.throws(() => assertCanSubletUnder({ ...activeMain, mainTenancyId: "main-1" }, "flat-1"), BadRequestError);
  });
});

describe("assertNoActiveMainTenant", () => {
  it("allows a main tenant in an empty flat", () => {
    assert.doesNotThrow(() => assertNoActiveMainTenant(null));
  });

  it("refuses a second ACTIVE main tenant in the same flat", () => {
    assert.throws(() => assertNoActiveMainTenant({ nameEn: "Abdul Karim" }), ConflictError);
  });
});

describe("describeChanges", () => {
  it("lists only the fields that changed", () => {
    const changes = describeChanges(
      { rentAmount: 15000, phone: "01712345678", nameBn: null },
      { rentAmount: 16000, phone: "01712345678", nameBn: "করিম" },
    );
    assert.deepEqual(changes, {
      rentAmount: { from: 15000, to: 16000 },
      nameBn: { from: null, to: "করিম" },
    });
  });

  it("returns nothing when no value changed", () => {
    assert.deepEqual(describeChanges({ hasWifi: true }, { hasWifi: true }), {});
  });
});

describe("assertCanDeleteTenancy", () => {
  const nothingLinked = { paymentCount: 0, hasAdvance: false, utilityBillCount: 0, subletCount: 0 };

  it("allows deleting a tenant with no money and no sublet tenants", () => {
    assert.doesNotThrow(() => assertCanDeleteTenancy(nothingLinked));
  });

  it("refuses a tenant with a rent payment, voided or not", () => {
    assert.throws(
      () => assertCanDeleteTenancy({ ...nothingLinked, paymentCount: 1 }),
      (error) => error instanceof ConflictError && error.message.includes("1 rent payment (voided ones count too)"),
    );
  });

  it("refuses a tenant with an advance or utility bills, and names everything that is linked", () => {
    assert.throws(
      () => assertCanDeleteTenancy({ ...nothingLinked, paymentCount: 2, hasAdvance: true, utilityBillCount: 3 }),
      (error) =>
        error instanceof ConflictError &&
        error.message.includes("2 rent payments (voided ones count too), an advance, 3 utility bills"),
    );
  });

  it("asks to delete the sublet tenants first", () => {
    assert.throws(
      () => assertCanDeleteTenancy({ ...nothingLinked, subletCount: 1 }),
      (error) => error instanceof ConflictError && error.message === "Delete this tenant's 1 sublet tenant first",
    );
  });

  it("names the money first when both money and sublet tenants are linked", () => {
    assert.throws(
      () => assertCanDeleteTenancy({ ...nothingLinked, hasAdvance: true, subletCount: 2 }),
      (error) => error instanceof ConflictError && error.message.includes("money is linked to them: an advance"),
    );
  });
});

describe("findMoveOutProblems", () => {
  const living = { status: "ACTIVE" as const, moveInDate: "2026-01-01", moveOutDate: null, toLetPosted: false };

  it("allows a move-out day ahead of time, with the to-let sign up", () => {
    assert.deepEqual(findMoveOutProblems({ ...living, moveOutDate: "2027-03-31", toLetPosted: true }), []);
  });

  it("refuses a move-out day before the move-in day", () => {
    assert.equal(findMoveOutProblems({ ...living, moveOutDate: "2025-12-31" }).length, 1);
  });

  it("needs a move-out day for the to-let sign", () => {
    assert.equal(findMoveOutProblems({ ...living, toLetPosted: true }).length, 1);
  });

  it("does not let a tenant who left lose their move-out day", () => {
    assert.equal(findMoveOutProblems({ ...living, status: "LEFT" }).length, 1);
  });
});

describe("pickLeaveDay", () => {
  const tenant = {
    status: "ACTIVE" as const,
    activeSubletCount: 0,
    moveInDate: "2026-01-01",
    savedMoveOutDate: null,
    advanceStatus: null,
  };
  const today = "2027-03-31";

  it("uses the day sent, else the day already saved", () => {
    assert.equal(pickLeaveDay(tenant, "2027-03-30", today), "2027-03-30");
    assert.equal(pickLeaveDay({ ...tenant, savedMoveOutDate: "2027-03-31" }, undefined, today), "2027-03-31");
  });

  it("needs a move-out day", () => {
    assert.throws(() => pickLeaveDay(tenant, undefined, today), BadRequestError);
  });

  it("waits until an advance we still hold is settled", () => {
    assert.throws(() => pickLeaveDay({ ...tenant, advanceStatus: "HELD" }, "2027-03-30", today), ConflictError);
    for (const advanceStatus of ["ADJUSTED", "FORFEITED", "REFUNDED"] as const) {
      assert.equal(pickLeaveDay({ ...tenant, advanceStatus }, "2027-03-30", today), "2027-03-30");
    }
  });

  it("refuses a day in the future or before the move-in day", () => {
    assert.throws(() => pickLeaveDay(tenant, "2027-04-01", today), BadRequestError);
    assert.throws(() => pickLeaveDay(tenant, "2025-12-31", today), BadRequestError);
  });

  it("refuses a tenant who already left, and a main tenant whose sublet tenants still live here", () => {
    assert.throws(() => pickLeaveDay({ ...tenant, status: "LEFT" }, "2027-03-30", today), ConflictError);
    assert.throws(() => pickLeaveDay({ ...tenant, activeSubletCount: 1 }, "2027-03-30", today), ConflictError);
  });
});
