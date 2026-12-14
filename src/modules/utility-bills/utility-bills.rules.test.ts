import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError, ConflictError } from "../../lib/app-error";
import { dateFromDateOnly } from "../../lib/date-only";
import {
  assertCanChangeAmount,
  assertCanEnterElectricity,
  assertPalliBidyutLastDate,
  assertCanPay,
  billKey,
  billStatus,
  findCurrentPayment,
  pickFixedFeeBills,
} from "./utility-bills.rules";

const day = dateFromDateOnly;

describe("billStatus", () => {
  it("is PAID with a payment and UNPAID without", () => {
    assert.equal(billStatus(1200, true), "PAID");
    assert.equal(billStatus(1200, false), "UNPAID");
  });

  it("is PAID for a bill set to 0 taka", () => {
    assert.equal(billStatus(0, false), "PAID");
  });
});

describe("findCurrentPayment", () => {
  it("skips voided payments", () => {
    const payments = [
      { id: "old", voidedAt: new Date() },
      { id: "new", voidedAt: null },
    ];
    assert.equal(findCurrentPayment(payments)?.id, "new");
    assert.equal(findCurrentPayment([{ id: "old", voidedAt: new Date() }]), null);
  });
});

describe("assertCanEnterElectricity", () => {
  const postpaid = { mainTenancyId: null, meterType: "POSTPAID" as const, moveInDate: day("2026-05-01"), moveOutDate: null };

  it("allows a postpaid main tenant for this month or an earlier one", () => {
    assert.doesNotThrow(() => assertCanEnterElectricity(postpaid, "2026-12", "2026-12"));
    assert.doesNotThrow(() => assertCanEnterElectricity(postpaid, "2026-11", "2026-12"));
  });

  it("refuses a future month", () => {
    assert.throws(() => assertCanEnterElectricity(postpaid, "2027-01", "2026-12"), BadRequestError);
  });

  it("refuses a prepaid meter and a sublet tenant", () => {
    assert.throws(() => assertCanEnterElectricity({ ...postpaid, meterType: "PREPAID" }, "2026-12", "2026-12"), BadRequestError);
    assert.throws(() => assertCanEnterElectricity({ ...postpaid, mainTenancyId: "main" }, "2026-12", "2026-12"), BadRequestError);
  });

  it("refuses a month before the tenant moved in", () => {
    assert.throws(() => assertCanEnterElectricity(postpaid, "2026-04", "2026-12"), BadRequestError);
  });

  it("allows the last month of a tenant who has left, but not a month after", () => {
    const left = { ...postpaid, moveOutDate: day("2026-11-30") };
    assert.doesNotThrow(() => assertCanEnterElectricity(left, "2026-11", "2026-12"));
    assert.throws(() => assertCanEnterElectricity(left, "2026-12", "2026-12"), BadRequestError);
  });
});

describe("pickFixedFeeBills", () => {
  const tenant = {
    id: "a",
    moveInDate: day("2026-05-01"),
    moveOutDate: null,
    hasWifi: true,
    wifiFee: 500,
    hasWaste: true,
    wasteFee: 100,
  };

  it("makes a wifi and a waste bill at the tenant's fees", () => {
    assert.deepEqual(pickFixedFeeBills([tenant], "2026-12", new Set()), [
      { tenancyId: "a", type: "WIFI", amount: 500 },
      { tenancyId: "a", type: "WASTE", amount: 100 },
    ]);
  });

  it("makes no bill for a service the tenant does not have", () => {
    const noWifi = { ...tenant, hasWifi: false, wifiFee: null };
    assert.deepEqual(pickFixedFeeBills([noWifi], "2026-12", new Set()), [{ tenancyId: "a", type: "WASTE", amount: 100 }]);
  });

  it("skips bills that already exist, so pressing twice adds nothing", () => {
    const existing = new Set([billKey("a", "WIFI"), billKey("a", "WASTE")]);
    assert.deepEqual(pickFixedFeeBills([tenant], "2026-12", existing), []);
  });

  it("adds only the missing bill when wifi was turned on after the first press", () => {
    assert.deepEqual(pickFixedFeeBills([tenant], "2026-12", new Set([billKey("a", "WASTE")])), [
      { tenancyId: "a", type: "WIFI", amount: 500 },
    ]);
  });

  it("skips a tenant who did not live here that month", () => {
    assert.deepEqual(pickFixedFeeBills([{ ...tenant, moveInDate: day("2027-01-05") }], "2026-12", new Set()), []);
  });
});

describe("assertCanPay", () => {
  it("allows an unpaid bill", () => {
    assert.doesNotThrow(() => assertCanPay({ amount: 1200, isPaid: false }));
  });

  it("refuses a bill that is already paid, or is 0 taka", () => {
    assert.throws(() => assertCanPay({ amount: 1200, isPaid: true }), ConflictError);
    assert.throws(() => assertCanPay({ amount: 0, isPaid: false }), ConflictError);
  });
});

describe("assertCanChangeAmount", () => {
  it("allows a new amount on an unpaid bill, 0 included", () => {
    assert.doesNotThrow(() => assertCanChangeAmount({ amount: 1200, isPaid: false }, 1350));
    assert.doesNotThrow(() => assertCanChangeAmount({ amount: 1200, isPaid: false }, 0));
  });

  it("refuses a paid bill and the same amount", () => {
    assert.throws(() => assertCanChangeAmount({ amount: 1200, isPaid: true }, 1350), ConflictError);
    assert.throws(() => assertCanChangeAmount({ amount: 1200, isPaid: false }, 1200), BadRequestError);
  });
});

describe("assertPalliBidyutLastDate", () => {
  it("accepts a last day in the 3 months after the bill's month", () => {
    assert.doesNotThrow(() => assertPalliBidyutLastDate("2026-11", "2026-12-01"));
    assert.doesNotThrow(() => assertPalliBidyutLastDate("2026-11", "2027-01-05"));
    assert.doesNotThrow(() => assertPalliBidyutLastDate("2026-11", "2027-02-28"));
  });

  it("refuses a day inside the bill's own month, or much later (a typing mistake)", () => {
    assert.throws(() => assertPalliBidyutLastDate("2026-11", "2026-11-30"), BadRequestError);
    assert.throws(() => assertPalliBidyutLastDate("2026-11", "2027-03-01"), BadRequestError);
  });
});
