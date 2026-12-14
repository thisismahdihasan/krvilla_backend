import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env";

// Two keys made from JWT_SECRET, so no extra environment variable is needed.
// Changing JWT_SECRET changes both: then run POST /api/v1/telegram/setup again.

function derive(purpose: string): string {
  return createHmac("sha256", env.JWT_SECRET).update(`krvilla ${purpose}`).digest("hex");
}

// Telegram sends this back in the X-Telegram-Bot-Api-Secret-Token header on every call to the webhook
export function webhookSecret(): string {
  return derive("telegram webhook").slice(0, 48);
}

// Signs the WhatsApp links under the Telegram buttons
export function whatsappLinkKey(): string {
  return derive("whatsapp links");
}

export function sameText(given: string | undefined, expected: string): boolean {
  if (given === undefined) return false;
  const first = Buffer.from(given);
  const second = Buffer.from(expected);
  return first.length === second.length && timingSafeEqual(first, second);
}
