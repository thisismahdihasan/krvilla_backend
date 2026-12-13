import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError, ConflictError } from "../../lib/app-error";
import {
  assertCanDeleteTenancy,
  assertCanSubletUnder,
  assertNoActiveMainTenant,
  describeChanges,
  findBillProblems,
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
