import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError, ConflictError } from "../../lib/app-error";
import { dateFromDateOnly } from "../../lib/date-only";
import {
  assertMonthNotTooFarAhead,
  assertNewAmountCoversPaid,
  assertPaymentFits,
  dueDateOf,
  monthOf,
  monthStart,
  nextMonth,
  pickTenanciesToCharge,
  rentStatus,
  sumPaid,
} from "./rent-charges.rules";

describe("month helpers", () => {
  it("stores a month as its first day and is due on the month's last day", () => {
    assert.equal(monthStart("2026-12").toISOString(), "2026-12-01T00:00:00.000Z");
    assert.equal(dueDateOf("2026-12", 10).toISOString(), "2026-12-10T00:00:00.000Z");
    assert.equal(dueDateOf("2027-01", 8).toISOString(), "2027-01-08T00:00:00.000Z");
  });

  it("reads the month back from a stored date", () => {
    assert.equal(monthOf(dateFromDateOnly("2026-12-01")), "2026-12");
  });

  it("goes from December to January of the next year", () => {
    assert.equal(nextMonth("2026-12"), "2027-01");
    assert.equal(nextMonth("2026-09"), "2026-10");
  });

  it("allows this month and next month only", () => {
    assert.doesNotThrow(() => assertMonthNotTooFarAhead("2026-12", "2026-12"));
    assert.doesNotThrow(() => assertMonthNotTooFarAhead("2027-01", "2026-12"));
    assert.doesNotThrow(() => assertMonthNotTooFarAhead("2026-06", "2026-12"));
    assert.throws(() => assertMonthNotTooFarAhead("2027-02", "2026-12"), BadRequestError);
  });
});

describe("sumPaid", () => {
  it("adds up payments and leaves out voided ones", () => {
    const payments = [
      { amount: 5000, voidedAt: null },
      { amount: 3000, voidedAt: new Date() },
      { amount: 2000, voidedAt: null },
    ];
    assert.equal(sumPaid(payments), 7000);
  });
});

describe("rentStatus", () => {
  const charge = { amountDue: 8000, paidTotal: 0, dueDay: "2026-12-10" };

  it("is UNPAID before the 10th with nothing paid", () => {
    assert.equal(rentStatus(charge, "2026-12-05"), "UNPAID");
  });

  it("is still UNPAID on the 10th itself", () => {
    assert.equal(rentStatus(charge, "2026-12-10"), "UNPAID");
  });

  it("is PARTIAL before the 10th with some paid", () => {
    assert.equal(rentStatus({ ...charge, paidTotal: 5000 }, "2026-12-05"), "PARTIAL");
  });

  it("is OVERDUE from the 11th while money is left, even when part was paid", () => {
    assert.equal(rentStatus(charge, "2026-12-11"), "OVERDUE");
    assert.equal(rentStatus({ ...charge, paidTotal: 5000 }, "2026-12-11"), "OVERDUE");
  });

  it("is PAID when everything is paid, also late", () => {
    assert.equal(rentStatus({ ...charge, paidTotal: 8000 }, "2027-01-20"), "PAID");
  });

  it("is PAID for a month whose amount was changed to zero", () => {
    assert.equal(rentStatus({ ...charge, amountDue: 0 }, "2026-12-20"), "PAID");
  });
});

describe("assertPaymentFits", () => {
  it("allows a partial payment and paying exactly what is left", () => {
    assert.doesNotThrow(() => assertPaymentFits({ amountDue: 8000, paidTotal: 0 }, 5000));
    assert.doesNotThrow(() => assertPaymentFits({ amountDue: 8000, paidTotal: 5000 }, 3000));
  });

  it("refuses paying more than what is left", () => {
    assert.throws(() => assertPaymentFits({ amountDue: 8000, paidTotal: 5000 }, 3001), ConflictError);
  });

  it("refuses any payment on a fully paid month", () => {
    assert.throws(() => assertPaymentFits({ amountDue: 8000, paidTotal: 8000 }, 1), ConflictError);
  });
});

describe("assertNewAmountCoversPaid", () => {
  it("allows lowering the amount down to what was paid", () => {
    assert.doesNotThrow(() => assertNewAmountCoversPaid(4000, 4000));
  });

  it("refuses an amount below what was already paid", () => {
    assert.throws(() => assertNewAmountCoversPaid(3000, 4000), ConflictError);
  });
});

describe("pickTenanciesToCharge", () => {
  const tenant = (id: string, moveIn: string, moveOut: string | null = null) => ({
    id,
    rentAmount: 8000,
    moveInDate: dateFromDateOnly(moveIn),
    moveOutDate: moveOut ? dateFromDateOnly(moveOut) : null,
  });

  it("charges a tenant who moved in before or during the month", () => {
    const picked = pickTenanciesToCharge([tenant("a", "2026-05-01"), tenant("b", "2026-12-20")], "2026-12", new Set());
    assert.deepEqual(
      picked.map((tenancy) => tenancy.id),
      ["a", "b"],
    );
  });

  it("skips a tenant who moves in after the month", () => {
    assert.deepEqual(pickTenanciesToCharge([tenant("a", "2027-01-02")], "2026-12", new Set()), []);
  });

  it("skips a tenant who moved out before the month, but charges one leaving during it", () => {
    const picked = pickTenanciesToCharge(
      [tenant("a", "2026-01-01", "2026-11-30"), tenant("b", "2026-01-01", "2026-12-15")],
      "2026-12",
      new Set(),
    );
    assert.deepEqual(
      picked.map((tenancy) => tenancy.id),
      ["b"],
    );
  });

  it("skips a tenant who already has a charge for the month, so pressing twice adds nothing", () => {
    assert.deepEqual(pickTenanciesToCharge([tenant("a", "2026-01-01")], "2026-12", new Set(["a"])), []);
  });
});
