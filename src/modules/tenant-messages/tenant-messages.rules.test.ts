import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { monthlyItems, payByDay, totalOf, unpaidBill, unpaidRent } from "./tenant-messages.rules";

const voided = new Date("2026-12-05T10:00:00.000Z");

describe("unpaidRent", () => {
  it("is what is left after the payments that count", () => {
    const charge = { amountDue: 8500, payments: [{ amount: 3000, voidedAt: null }, { amount: 2000, voidedAt: voided }] };
    assert.equal(unpaidRent(charge), 5500);
  });

  it("is 0 with no charge or when fully paid", () => {
    assert.equal(unpaidRent(null), 0);
    assert.equal(unpaidRent({ amountDue: 8500, payments: [{ amount: 8500, voidedAt: null }] }), 0);
  });
});

describe("unpaidBill", () => {
  it("is the whole amount while unpaid", () => {
    assert.equal(unpaidBill({ type: "WASTE", amount: 100, payments: [] }), 100);
  });

  it("is the whole amount again when the only payment was voided", () => {
    assert.equal(unpaidBill({ type: "WASTE", amount: 100, payments: [{ voidedAt: voided }] }), 100);
  });

  it("is 0 when paid, set to 0 taka, or missing", () => {
    assert.equal(unpaidBill({ type: "WASTE", amount: 100, payments: [{ voidedAt: null }] }), 0);
    assert.equal(unpaidBill({ type: "WASTE", amount: 0, payments: [] }), 0);
    assert.equal(unpaidBill(undefined), 0);
  });
});

describe("monthlyItems", () => {
  const charge = { amountDue: 8500, payments: [] };
  const waste = { type: "WASTE" as const, amount: 100, payments: [] };
  const wifi = { type: "WIFI" as const, amount: 500, payments: [] };
  const november = { type: "ELECTRICITY" as const, month: "2026-11", amount: 1100, payments: [] };
  const december = { type: "ELECTRICITY" as const, month: "2026-12", amount: 1200, payments: [] };

  it("lists rent, waste and wifi of the month in that order, without electricity unless asked", () => {
    const result = monthlyItems("2027-01", charge, [wifi, waste], [december], false);
    assert.deepEqual(result.items, [
      { type: "RENT", month: "2027-01", amount: 8500 },
      { type: "WASTE", month: "2027-01", amount: 100 },
      { type: "WIFI", month: "2027-01", amount: 500 },
    ]);
    assert.equal(result.electricityAvailable, true);
  });

  it("adds every unpaid electricity bill, oldest first, each with its own month", () => {
    // December's paper bill comes in January, so the January message carries it
    const { items } = monthlyItems("2027-02", charge, [waste], [december, november], true);
    assert.deepEqual(items.slice(-2), [
      { type: "ELECTRICITY", month: "2026-11", amount: 1100 },
      { type: "ELECTRICITY", month: "2026-12", amount: 1200 },
    ]);
  });

  it("leaves out paid and 0 taka electricity bills", () => {
    const paidNovember = { ...november, payments: [{ voidedAt: null }] };
    const cancelled = { ...december, amount: 0 };
    const result = monthlyItems("2027-01", charge, [waste], [paidNovember, cancelled], true);
    assert.deepEqual(result.items.map((item) => item.type), ["RENT", "WASTE"]);
    assert.equal(result.electricityAvailable, false);
  });

  it("has no wifi line for a tenant without a wifi bill", () => {
    const { items } = monthlyItems("2026-12", charge, [waste], [], false);
    assert.ok(!items.some((item) => item.type === "WIFI"));
  });

  it("leaves out what is paid and shows only the rest of a part-paid rent", () => {
    const partRent = { amountDue: 8500, payments: [{ amount: 5000, voidedAt: null }] };
    const paidWaste = { ...waste, payments: [{ voidedAt: null }] };
    const { items } = monthlyItems("2026-12", partRent, [paidWaste, wifi], [], false);
    assert.deepEqual(items, [
      { type: "RENT", month: "2026-12", amount: 3500 },
      { type: "WIFI", month: "2026-12", amount: 500 },
    ]);
  });
});

describe("totalOf", () => {
  it("adds up the items", () => {
    const items = [
      { type: "RENT" as const, month: "2026-12", amount: 8500 },
      { type: "WASTE" as const, month: "2026-12", amount: 100 },
      { type: "WIFI" as const, month: "2026-12", amount: 500 },
    ];
    assert.equal(totalOf(items), 9100);
  });
});

describe("payByDay", () => {
  const rent = [{ type: "RENT" as const, month: "2026-12", amount: 8500 }];

  it("is the due day while it has not passed", () => {
    assert.equal(payByDay(rent, "2026-12-10", "2026-12-01"), "2026-12-10");
    assert.equal(payByDay(rent, "2026-12-10", "2026-12-10"), "2026-12-10");
  });

  it("is null after the due day, or when the message has no rent", () => {
    assert.equal(payByDay(rent, "2026-12-10", "2026-12-11"), null);
    assert.equal(payByDay([{ type: "WASTE", month: "2026-12", amount: 100 }], "2026-12-10", "2026-12-01"), null);
  });
});
