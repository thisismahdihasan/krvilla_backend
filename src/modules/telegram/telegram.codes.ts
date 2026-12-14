import type { TenantMessageKind } from "../../generated/prisma/enums";

// Telegram buttons carry a short text (at most 64 bytes) that comes back when the button is pressed.
// This file turns what a button means into that text and back. Ids are database ids (letters and digits).
//
//   snz:1                     "remind me later", the second snooze button
//   elh                       "আজ বিল আসেনি": hide the "electricity not entered" part for today
//   snt:RF:<tenancyId>:2026-12  "পাঠিয়েছি" for a rent message (RF first, RR reminder, RO overdue)
//   snt:EN:<billId>           "পাঠিয়েছি" for an electricity message (EN new bill, ER reminder)
//   pbp:<billId>              "জমা দিয়েছি": we paid this bill to Palli Bidyut
//   tlp:<tenancyId>           "সাইন লাগিয়েছি": the to-let sign is up

const KIND_CODES: Record<TenantMessageKind, string> = {
  RENT_FIRST: "RF",
  RENT_REMINDER: "RR",
  RENT_OVERDUE: "RO",
  ELECTRICITY_NEW: "EN",
  ELECTRICITY_REMINDER: "ER",
};

const KINDS_BY_CODE = new Map(Object.entries(KIND_CODES).map(([kind, code]) => [code, kind as TenantMessageKind]));

// Which WhatsApp message: a rent message is for a tenant and a month, an electricity message for one bill
export type MessageTarget =
  | { kind: "RENT_FIRST" | "RENT_REMINDER" | "RENT_OVERDUE"; tenancyId: string; month: string }
  | { kind: "ELECTRICITY_NEW" | "ELECTRICITY_REMINDER"; billId: string };

export type ButtonAction =
  | { type: "SNOOZE"; index: number }
  | { type: "HIDE_ELECTRICITY" }
  | { type: "SENT"; target: MessageTarget }
  | { type: "PALLI_BIDYUT_PAID"; billId: string }
  | { type: "TO_LET_POSTED"; tenancyId: string };

const ID = /^[A-Za-z0-9]{1,30}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isElectricityKind(kind: TenantMessageKind): kind is "ELECTRICITY_NEW" | "ELECTRICITY_REMINDER" {
  return kind === "ELECTRICITY_NEW" || kind === "ELECTRICITY_REMINDER";
}

// The target as text, with a separator that never appears in ids or months: "RF:<id>:2026-12", "EN:<id>"
export function encodeTarget(target: MessageTarget, separator = ":"): string {
  const code = KIND_CODES[target.kind];
  return "billId" in target
    ? [code, target.billId].join(separator)
    : [code, target.tenancyId, target.month].join(separator);
}

export function decodeTarget(parts: string[]): MessageTarget | null {
  const [code, id, month] = parts;
  const kind = code === undefined ? undefined : KINDS_BY_CODE.get(code);
  if (!kind || !id || !ID.test(id)) return null;
  if (isElectricityKind(kind)) {
    return parts.length === 2 ? { kind, billId: id } : null;
  }
  return parts.length === 3 && month && MONTH.test(month) ? { kind, tenancyId: id, month } : null;
}

export function encodeButton(action: ButtonAction): string {
  switch (action.type) {
    case "SNOOZE":
      return `snz:${action.index}`;
    case "HIDE_ELECTRICITY":
      return "elh";
    case "SENT":
      return `snt:${encodeTarget(action.target)}`;
    case "PALLI_BIDYUT_PAID":
      return `pbp:${action.billId}`;
    case "TO_LET_POSTED":
      return `tlp:${action.tenancyId}`;
  }
}

// Anything that does not look exactly like one of ours is ignored
export function decodeButton(data: string): ButtonAction | null {
  const [type, ...rest] = data.split(":");
  const id = rest[0] ?? "";
  switch (type) {
    case "snz": {
      const index = Number(id);
      return rest.length === 1 && Number.isInteger(index) && index >= 0 && index < 3 ? { type: "SNOOZE", index } : null;
    }
    case "elh":
      return rest.length === 0 ? { type: "HIDE_ELECTRICITY" } : null;
    case "snt": {
      const target = decodeTarget(rest);
      return target ? { type: "SENT", target } : null;
    }
    case "pbp":
      return rest.length === 1 && ID.test(id) ? { type: "PALLI_BIDYUT_PAID", billId: id } : null;
    case "tlp":
      return rest.length === 1 && ID.test(id) ? { type: "TO_LET_POSTED", tenancyId: id } : null;
    default:
      return null;
  }
}
