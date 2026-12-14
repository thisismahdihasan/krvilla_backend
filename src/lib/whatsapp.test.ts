import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { phoneForWhatsapp, whatsappLink } from "./whatsapp";

describe("phoneForWhatsapp", () => {
  it("puts Bangladesh's country code in front", () => {
    assert.equal(phoneForWhatsapp("01712345678"), "8801712345678");
  });
});

describe("whatsappLink", () => {
  it("opens a chat with the number and the message written in", () => {
    assert.equal(whatsappLink("01712345678", "Hi"), "https://wa.me/8801712345678?text=Hi");
  });

  it("encodes Bangla letters, new lines and the taka sign so the link stays whole", () => {
    const link = whatsappLink("01712345678", "ভাড়া: ৳ ৮,৫০০\nমোট & বাকি");
    assert.ok(!link.includes(" ") && !link.includes("\n") && !link.includes("&"));
    const text = new URL(link).searchParams.get("text");
    assert.equal(text, "ভাড়া: ৳ ৮,৫০০\nমোট & বাকি");
  });
});
