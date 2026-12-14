import type { TenantMessageKind } from "../../generated/prisma/enums";
import type { Digest, DigestTenant, MoveOut, PendingMessage } from "./reminders.digest";

// The daily Telegram message shows each tenant once, with everything about them together:
// what they owe, the message to send, the phone call, the move-out and the to-let sign.
// This file only regroups the digest by tenant. The words are in reminders.digest-text.ts.

export type Debt = { what: "RENT" | "ELECTRICITY"; month: string; amount: number };

export type TenantBlock = {
  tenant: DigestTenant;
  // Each unpaid amount once, rent first, then electricity, oldest month first
  debts: Debt[];
  messages: PendingMessage[];
  phone: boolean;
  moveOut: MoveOut | null;
  toLetSign: MoveOut | null;
};

const DEBT_ORDER: Record<Debt["what"], number> = { RENT: 0, ELECTRICITY: 1 };

const ELECTRICITY_KINDS: TenantMessageKind[] = ["ELECTRICITY_NEW", "ELECTRICITY_REMINDER"];

export function debtKindOf(kind: TenantMessageKind): Debt["what"] {
  return ELECTRICITY_KINDS.includes(kind) ? "ELECTRICITY" : "RENT";
}

// Tenants in flat order (1A, 1B, 2A ...). Tenants with nothing to do today are left out.
export function tenantBlocks(digest: Digest): TenantBlock[] {
  const blocks = new Map<string, TenantBlock>();
  const blockOf = (tenant: DigestTenant): TenantBlock => {
    let block = blocks.get(tenant.id);
    if (!block) {
      block = { tenant, debts: [], messages: [], phone: false, moveOut: null, toLetSign: null };
      blocks.set(tenant.id, block);
    }
    return block;
  };
  const thisMonth = digest.today.slice(0, 7);

  for (const message of digest.messages) {
    const block = blockOf(message.tenant);
    block.messages.push(message);
    addDebt(block, { what: debtKindOf(message.target.kind), month: message.month, amount: message.amount });
  }
  for (const call of digest.phoneCalls) {
    const block = blockOf(call.tenant);
    block.phone = true;
    addDebt(block, { what: call.what, month: call.month, amount: call.amount });
  }
  for (const rent of digest.unpaidRent) {
    addDebt(blockOf(rent.tenant), { what: "RENT", month: thisMonth, amount: rent.amount });
  }
  for (const moveOut of digest.moveOuts) {
    blockOf(moveOut.tenant).moveOut = moveOut;
  }
  for (const sign of digest.toLetSigns) {
    blockOf(sign.tenant).toLetSign = sign;
  }

  const list = [...blocks.values()];
  for (const block of list) {
    block.debts.sort((first, second) => DEBT_ORDER[first.what] - DEBT_ORDER[second.what] || first.month.localeCompare(second.month));
  }
  return list.sort((first, second) => first.tenant.flatCode.localeCompare(second.tenant.flatCode));
}

// The same amount can come from two places (the month's message and "unpaid after the last day"), so it is kept once
function addDebt(block: TenantBlock, debt: Debt) {
  const known = block.debts.some((existing) => existing.what === debt.what && existing.month === debt.month);
  if (!known) block.debts.push(debt);
}
