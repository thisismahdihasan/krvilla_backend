import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billMessageText, monthlyMessageText, receiptMessageText } from "./tenant-messages.text";

const karim = { nameEn: "Karim", nameBn: "করিম", flatCode: "2A" };
const items = [
  { type: "RENT" as const, month: "2026-12", amount: 8500 },
  { type: "WASTE" as const, month: "2026-12", amount: 100 },
  { type: "WIFI" as const, month: "2026-12", amount: 500 },
];

describe("monthlyMessageText", () => {
  it("writes the English message with every line and the total", () => {
    assert.equal(
      monthlyMessageText("EN", karim, "2026-12", items, 9100, "2026-12-10"),
      [
        "Karim,",
        "K.R Villa, Flat 2A",
        "Due for December 2026:",
        "Rent: Tk 8,500",
        "Waste bill: Tk 100",
        "Wifi bill: Tk 500",
        "Total: Tk 9,100",
        "Please pay by 10 December 2026. Thank you.",
      ].join("\n"),
    );
  });

  it("writes the Bangla message with the Bangla name and Bangla digits", () => {
    const text = monthlyMessageText("BN", karim, "2026-12", items, 9100, "2026-12-10");
    assert.ok(text.startsWith("করিম,\nকে.আর ভিলা, ফ্ল্যাট 2A\n"));
    assert.ok(text.includes("৳ ৮,৫০০"));
    assert.ok(text.includes("মোট: ৳ ৯,১০০"));
    assert.ok(!/[0-9],[0-9]/.test(text), "amounts use Bangla digits");
  });

  it("shows each electricity bill with its own month", () => {
    const withElectricity = [
      ...items,
      { type: "ELECTRICITY" as const, month: "2026-11", amount: 1100 },
      { type: "ELECTRICITY" as const, month: "2026-12", amount: 1200 },
    ];
    const english = monthlyMessageText("EN", karim, "2027-01", withElectricity, 11400, null);
    assert.ok(english.includes("Electricity bill (November 2026): Tk 1,100\nElectricity bill (December 2026): Tk 1,200"));
    assert.ok(english.includes("Total: Tk 11,400"));
    const bangla = monthlyMessageText("BN", karim, "2027-01", withElectricity, 11400, null);
    assert.ok(bangla.includes("বিদ্যুৎ বিল (নভেম্বর ২০২৬): ৳ ১,১০০"));
  });

  it("uses the English name in Bangla when no Bangla name was saved", () => {
    const text = monthlyMessageText("BN", { ...karim, nameBn: null }, "2026-12", items, 9100, null);
    assert.ok(text.startsWith("Karim,\n"));
  });

  it("has no total line for one item, and a plain closing without a due day", () => {
    const text = monthlyMessageText("EN", karim, "2026-12", [{ type: "WASTE", month: "2026-12", amount: 100 }], 100, null);
    assert.ok(!text.includes("Total"));
    assert.ok(text.endsWith("Please pay. Thank you."));
  });
});

describe("billMessageText", () => {
  it("names the bill, the month and the amount", () => {
    assert.equal(
      billMessageText("EN", karim, "2026-12", "ELECTRICITY", 1200),
      "Karim,\nK.R Villa, Flat 2A\nElectricity bill for December 2026: Tk 1,200\nPlease pay. Thank you.",
    );
  });
});

describe("receiptMessageText", () => {
  const link = "https://api.krvilla.com/api/v1/receipts/abc?lang=EN";

  it("says the money was received and gives the receipt link on its own line", () => {
    const text = receiptMessageText("EN", karim, "2026-12", { amount: 5000, fromAdvance: false, link });
    assert.equal(
      text,
      `Karim,\nK.R Villa, Flat 2A\nReceived Tk 5,000 rent for December 2026.\nReceipt:\n${link}\nThank you.`,
    );
  });

  it("says the rent was adjusted from the advance for an advance payment", () => {
    const text = receiptMessageText("EN", karim, "2026-12", { amount: 8500, fromAdvance: true, link });
    assert.ok(text.includes("Tk 8,500 rent for December 2026 was adjusted from the advance."));
  });
});
