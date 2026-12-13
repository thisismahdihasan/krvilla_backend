import { BadRequestError, ConflictError } from "../../lib/app-error";

// Small business rules for tenancies, kept free of the database so they are easy to test.

export type BillSettings = {
  hasWifi: boolean;
  wifiFee: number | null;
  hasWaste: boolean;
  wasteFee: number | null;
};

export type BillProblem = {
  field: "wifiFee" | "wasteFee";
  message: string;
};

type BillInput = {
  hasWifi: boolean;
  wifiFee?: number | null;
  hasWaste: boolean;
  wasteFee?: number | null;
};

// A fee only means something when the tenant has that service, so it is cleared when they do not
export function resolveBills(input: BillInput): BillSettings {
  return {
    hasWifi: input.hasWifi,
    wifiFee: input.hasWifi ? (input.wifiFee ?? null) : null,
    hasWaste: input.hasWaste,
    wasteFee: input.hasWaste ? (input.wasteFee ?? null) : null,
  };
}

// A tenant who has wifi or a waste bill must have its fee
export function findBillProblems(bills: BillSettings): BillProblem[] {
  const problems: BillProblem[] = [];
  if (bills.hasWifi && bills.wifiFee === null) {
    problems.push({ field: "wifiFee", message: "Wifi fee is required when the tenant has wifi" });
  }
  if (bills.hasWaste && bills.wasteFee === null) {
    problems.push({ field: "wasteFee", message: "Waste bill fee is required when the tenant has a waste bill" });
  }
  return problems;
}

export type ChangeValue = string | number | boolean | null;
export type FieldChanges = Record<string, { from: ChangeValue; to: ChangeValue }>;

// Lists only the fields whose value is different. This is what goes into the audit log.
export function describeChanges(
  before: Record<string, ChangeValue>,
  after: Record<string, ChangeValue>,
): FieldChanges {
  const changes: FieldChanges = {};
  for (const [field, newValue] of Object.entries(after)) {
    const oldValue = before[field] ?? null;
    if (oldValue !== newValue) {
      changes[field] = { from: oldValue, to: newValue };
    }
  }
  return changes;
}

type MainTenancy = {
  flatId: string;
  status: "ACTIVE" | "LEFT";
  mainTenancyId: string | null;
};

// A sublet tenant lives in the same flat as an ACTIVE main tenant, and a sublet cannot have its own sublet
export function assertCanSubletUnder(main: MainTenancy, flatId: string) {
  if (main.mainTenancyId !== null) {
    throw new BadRequestError("The chosen main tenant is a sublet tenant. Choose the main tenant of the flat.");
  }
  if (main.flatId !== flatId) {
    throw new BadRequestError("A sublet tenant must be in the same flat as their main tenant");
  }
  if (main.status !== "ACTIVE") {
    throw new ConflictError("The main tenant has left, so a sublet tenant cannot be added under them");
  }
}

// A flat can have only one ACTIVE main tenant. The database enforces this too.
export function assertNoActiveMainTenant(existing: { nameEn: string } | null) {
  if (existing) {
    throw new ConflictError(`This flat already has an active main tenant: ${existing.nameEn}`);
  }
}

// What is linked to a tenant. Decides whether a tenant added by mistake can be deleted.
export type TenancyLinks = {
  // Voided payments count too: they stay in the history forever
  paymentCount: number;
  hasAdvance: boolean;
  utilityBillCount: number;
  subletCount: number;
};

// Money records are never deleted (CLAUDE.md), so a tenant with any money linked stays.
// A main tenant's sublet tenants must be deleted first, one by one.
export function assertCanDeleteTenancy(links: TenancyLinks) {
  const money = describeLinkedMoney(links);
  if (money.length > 0) {
    throw new ConflictError(
      `This tenant cannot be deleted because money is linked to them: ${money.join(", ")}. ` +
        "Money records are never deleted.",
    );
  }
  if (links.subletCount > 0) {
    throw new ConflictError(`Delete this tenant's ${countOf(links.subletCount, "sublet tenant")} first`);
  }
}

function describeLinkedMoney(links: TenancyLinks): string[] {
  const money: string[] = [];
  if (links.paymentCount > 0) {
    money.push(`${countOf(links.paymentCount, "rent payment")} (voided ones count too)`);
  }
  if (links.hasAdvance) {
    money.push("an advance");
  }
  if (links.utilityBillCount > 0) {
    money.push(countOf(links.utilityBillCount, "utility bill"));
  }
  return money;
}

// countOf(1, "bill") is "1 bill", countOf(3, "bill") is "3 bills"
function countOf(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
