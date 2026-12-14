import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billMessageText, monthlyMessageText, receiptMessageText } from "./tenant-messages.text";

const karim = { nameEn: "Karim", nameBn: "করিম", gender: "MALE" as const, flatCode: "2A" };
const items = [
  { type: "RENT" as const, month: "2026-12", amount: 8500 },
  { type: "WASTE" as const, month: "2026-12", amount: 100 },
  { type: "WIFI" as const, month: "2026-12", amount: 500 },
];

describe("monthlyMessageText", () => {
  it("writes the English message with the header, every line, the divider and the total", () => {
    assert.equal(
      monthlyMessageText("EN", karim, "2026-12", items, 9100, true),
      [
        "*K.R Villa*",
        "Dear Karim,",
        "December 2026 bill, Flat 2A:",
        "",
        "Rent: Tk 8,500",
        "Waste bill: Tk 100",
        "Wifi: Tk 500",
        "━━━━━━━━━━",
        "*Total: Tk 9,100*",
        "",
        "Please pay by the 10th.",
        "Thank you.",
        "K.R Villa, Mobile: 01880230924",
      ].join("\n"),
    );
  });

  it("writes the Bangla message with the Bangla name and Bangla digits", () => {
    assert.equal(
      monthlyMessageText("BN", karim, "2026-12", items, 9100, true),
      [
        "*কে.আর ভিলা*",
        "আসসালামু আলাইকুম, করিম ভাই।",
        "ডিসেম্বর ২০২৬ মাসের বিল, ফ্ল্যাট 2A:",
        "",
        "ভাড়া: ৳ ৮,৫০০",
        "ময়লার বিল: ৳ ১০০",
        "ওয়াইফাই: ৳ ৫০০",
        "━━━━━━━━━━",
        "*মোট: ৳ ৯,১০০*",
        "",
        "অনুগ্রহ করে ১০ তারিখের মধ্যে পরিশোধ করুন।",
        "ধন্যবাদ।",
        "কে.আর ভিলা, মোবাইল: ০১৮৮০২৩০৯২৪",
      ].join("\n"),
    );
  });

  it("shows an electricity bill from another month with its own month", () => {
    const withElectricity = [
      ...items,
      { type: "ELECTRICITY" as const, month: "2026-11", amount: 1100 },
      { type: "ELECTRICITY" as const, month: "2026-12", amount: 1200 },
    ];
    const english = monthlyMessageText("EN", karim, "2026-12", withElectricity, 11400, true);
    assert.ok(english.includes("Electricity bill (November 2026): Tk 1,100\nElectricity bill: Tk 1,200\n━━━━━━━━━━"));
    assert.ok(english.includes("*Total: Tk 11,400*"));
    const bangla = monthlyMessageText("BN", karim, "2027-01", withElectricity, 11400, true);
    assert.ok(bangla.includes("বিদ্যুৎ বিল (নভেম্বর ২০২৬): ৳ ১,১০০\nবিদ্যুৎ বিল (ডিসেম্বর ২০২৬): ৳ ১,২০০"));
  });

  it("uses the English name in Bangla when no Bangla name was saved", () => {
    const text = monthlyMessageText("BN", { ...karim, nameBn: null }, "2026-12", items, 9100, true);
    assert.ok(text.includes("\nআসসালামু আলাইকুম, Karim ভাই।\n"));
  });

  it("greets a woman with আপু, and only by name when no gender is saved", () => {
    const salma = { nameEn: "Salma", nameBn: "সালমা", gender: "FEMALE" as const, flatCode: "3B" };
    assert.ok(monthlyMessageText("BN", salma, "2026-12", items, 9100, true).includes("\nআসসালামু আলাইকুম, সালমা আপু।\n"));
    const noGender = monthlyMessageText("BN", { ...karim, gender: null }, "2026-12", items, 9100, true);
    assert.ok(noGender.includes("\nআসসালামু আলাইকুম, করিম।\n"));
    assert.ok(monthlyMessageText("EN", salma, "2026-12", items, 9100, true).includes("\nDear Salma,\n"));
  });

  it("asks to pay soon once the 10th has passed", () => {
    assert.ok(monthlyMessageText("EN", karim, "2026-12", items, 9100, false).includes("\nPlease pay as soon as you can.\n"));
    assert.ok(monthlyMessageText("BN", karim, "2026-12", items, 9100, false).includes("\nঅনুগ্রহ করে দ্রুত পরিশোধ করুন।\n"));
  });
});

describe("billMessageText", () => {
  it("lays out one bill like the monthly message, with the bill as its only line", () => {
    assert.equal(
      billMessageText("EN", karim, "2026-12", "ELECTRICITY", 1200, false),
      [
        "*K.R Villa*",
        "Dear Karim,",
        "December 2026 bill, Flat 2A:",
        "",
        "Electricity bill: Tk 1,200",
        "━━━━━━━━━━",
        "*Total: Tk 1,200*",
        "",
        "Please pay as soon as you can.",
        "Thank you.",
        "K.R Villa, Mobile: 01880230924",
      ].join("\n"),
    );
  });
});

describe("receiptMessageText", () => {
  const link = "https://api.krvilla.com/api/v1/receipts/abc?lang=EN";

  it("gives the amount received in bold and the receipt link on its own line, with no request to pay", () => {
    const text = receiptMessageText("EN", karim, "2026-12", { amount: 5000, fromAdvance: false, link });
    assert.equal(
      text,
      [
        "*K.R Villa*",
        "Dear Karim,",
        "December 2026 rent, Flat 2A:",
        "",
        "*Received: Tk 5,000*",
        "━━━━━━━━━━",
        "Receipt:",
        link,
        "",
        "Thank you.",
        "K.R Villa, Mobile: 01880230924",
      ].join("\n"),
    );
    assert.ok(!text.includes("Please pay"));
  });

  it("says the rent was adjusted from the advance for an advance payment", () => {
    const text = receiptMessageText("BN", karim, "2026-12", { amount: 8500, fromAdvance: true, link });
    assert.ok(text.includes("ডিসেম্বর ২০২৬ মাসের ভাড়া, ফ্ল্যাট 2A:\n\n*অগ্রিম থেকে সমন্বয়: ৳ ৮,৫০০*\n"));
  });
});
