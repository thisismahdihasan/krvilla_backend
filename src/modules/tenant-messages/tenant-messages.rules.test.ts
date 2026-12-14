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
  const electricity = { type: "ELECTRICITY" as const, amount: 1200, payments: [] };

  it("lists rent, waste and wifi in that order, without electricity unless asked", () => {
    const result = monthlyItems(charge, [wifi, electricity, waste], false);
    assert.deepEqual(result.items, [
      { type: "RENT", amount: 8500 },
      { type: "WASTE", amount: 100 },
      { type: "WIFI", amount: 500 },
    ]);
    assert.equal(result.electricityAvailable, true);
  });

  it("adds electricity last when asked and it is unpaid", () => {
    const { items } = monthlyItems(charge, [waste, electricity], true);
    assert.deepEqual(items.at(-1), { type: "ELECTRICITY", amount: 1200 });
  });

  it("has no wifi line for a tenant without a wifi bill", () => {
    const { items } = monthlyItems(charge, [waste], false);
    assert.ok(!items.some((item) => item.type === "WIFI"));
  });

  it("asking for electricity changes nothing when it is not entered or already paid", () => {
    const paidElectricity = { ...electricity, payments: [{ voidedAt: null }] };
    for (const bills of [[waste], [waste, paidElectricity]]) {
      const result = monthlyItems(charge, bills, true);
      assert.deepEqual(result.items.map((item) => item.type), ["RENT", "WASTE"]);
      assert.equal(result.electricityAvailable, false);
    }
  });

  it("leaves out what is paid and shows only the rest of a part-paid rent", () => {
    const partRent = { amountDue: 8500, payments: [{ amount: 5000, voidedAt: null }] };
    const paidWaste = { ...waste, payments: [{ voidedAt: null }] };
    const { items } = monthlyItems(partRent, [paidWaste, wifi], false);
    assert.deepEqual(items, [
      { type: "RENT", amount: 3500 },
      { type: "WIFI", amount: 500 },
    ]);
  });
});

describe("totalOf", () => {
  it("adds up the items", () => {
    assert.equal(totalOf([{ type: "RENT", amount: 8500 }, { type: "WASTE", amount: 100 }, { type: "WIFI", amount: 500 }]), 9100);
  });
});

describe("payByDay", () => {
  const rent = [{ type: "RENT" as const, amount: 8500 }];

  it("is the due day while it has not passed", () => {
    assert.equal(payByDay(rent, "2026-12-10", "2026-12-01"), "2026-12-10");
    assert.equal(payByDay(rent, "2026-12-10", "2026-12-10"), "2026-12-10");
  });

  it("is null after the due day, or when the message has no rent", () => {
    assert.equal(payByDay(rent, "2026-12-10", "2026-12-11"), null);
    assert.equal(payByDay([{ type: "WASTE", amount: 100 }], "2026-12-10", "2026-12-01"), null);
  });
});
