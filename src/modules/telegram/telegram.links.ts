import { createHmac, timingSafeEqual } from "node:crypto";
import { decodeTarget, encodeTarget, type MessageTarget } from "./telegram.codes";

// The WhatsApp buttons in Telegram open a short link on this API, which writes the message fresh
// (with the amounts as they are at that moment) and sends the phone on to WhatsApp.
// A wa.me link with a whole Bangla message in it is too long for a Telegram button.
//
// The link is signed, so nobody can change it to see another tenant's message, and it stops working after
// a couple of days. Example: /api/v1/hooks/whatsapp?t=RF.cmj1abc.2026-12&e=2026-12-16&s=Xy3...

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function signatureOf(key: string, target: string, expiresOn: string): string {
  return createHmac("sha256", key).update(`whatsapp|${target}|${expiresOn}`).digest("base64url").slice(0, 22);
}

export function whatsappRedirectUrl(apiOrigin: string, key: string, target: MessageTarget, expiresOn: string): string {
  const encoded = encodeTarget(target, ".");
  const query = new URLSearchParams({ t: encoded, e: expiresOn, s: signatureOf(key, encoded, expiresOn) });
  return `${apiOrigin}/api/v1/hooks/whatsapp?${query.toString()}`;
}

export type RedirectQuery = { t?: unknown; e?: unknown; s?: unknown };

// The target when the link is ours, unchanged and not too old. today is like "2026-12-14".
export function readWhatsappRedirect(key: string, query: RedirectQuery, today: string): MessageTarget | "EXPIRED" | null {
  const { t, e, s } = query;
  if (typeof t !== "string" || typeof e !== "string" || typeof s !== "string" || !DAY.test(e)) return null;

  const expected = Buffer.from(signatureOf(key, t, e));
  const given = Buffer.from(s);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (today > e) return "EXPIRED";
  return decodeTarget(t.split("."));
}
