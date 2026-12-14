import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readWhatsappRedirect, whatsappRedirectUrl } from "./telegram.links";

const key = "test-key";
const target = { kind: "RENT_REMINDER" as const, tenancyId: "cmj1abc", month: "2026-12" };

function queryOf(url: string) {
  return Object.fromEntries(new URL(url).searchParams);
}

describe("WhatsApp redirect links", () => {
  const url = whatsappRedirectUrl("https://api.example.com", key, target, "2026-12-16");

  it("reads back the message a link was made for", () => {
    assert.ok(url.startsWith("https://api.example.com/api/v1/hooks/whatsapp?t=RR.cmj1abc.2026-12&e=2026-12-16&s="));
    assert.deepEqual(readWhatsappRedirect(key, queryOf(url), "2026-12-16"), target);
  });

  it("stops working after its last day", () => {
    assert.equal(readWhatsappRedirect(key, queryOf(url), "2026-12-17"), "EXPIRED");
  });

  it("refuses a link that was changed, or signed with another key", () => {
    const changed = { ...queryOf(url), t: "RR.someoneelse.2026-12" };
    assert.equal(readWhatsappRedirect(key, changed, "2026-12-15"), null);
    assert.equal(readWhatsappRedirect("other-key", queryOf(url), "2026-12-15"), null);
    assert.equal(readWhatsappRedirect(key, {}, "2026-12-15"), null);
  });
});
