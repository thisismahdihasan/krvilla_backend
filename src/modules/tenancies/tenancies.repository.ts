import type { Gender, MeterType, ReceiptLanguage, ReceiptNameOn, TenancyStatus } from "../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import type { FieldChanges } from "./tenancies.rules";

const personSelect = { id: true, nameEn: true, status: true } as const;

const summarySelect = {
  id: true,
  status: true,
  flat: { select: { id: true, code: true } },
  mainTenancyId: true,
  nameEn: true,
  nameBn: true,
  phone: true,
  rentAmount: true,
  moveInDate: true,
} as const;

const detailSelect = {
  id: true,
  status: true,
  flat: { select: { id: true, code: true } },
  mainTenancy: { select: personSelect },
  subTenancies: { select: personSelect, orderBy: { moveInDate: "asc" } },
  receiptNameOn: true,
  nameEn: true,
  nameBn: true,
  gender: true,
  language: true,
  phone: true,
  rentAmount: true,
  meterType: true,
  meterNumber: true,
  hasWifi: true,
  wifiFee: true,
  hasWaste: true,
  wasteFee: true,
  moveInDate: true,
  moveOutDate: true,
  toLetPosted: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
} as const;

// The fields an admin can change with the edit endpoint, and the status and main tenant the checks need
const editableSelect = {
  status: true,
  mainTenancyId: true,
  receiptNameOn: true,
  nameEn: true,
  nameBn: true,
  gender: true,
  language: true,
  phone: true,
  rentAmount: true,
  meterType: true,
  meterNumber: true,
  hasWifi: true,
  wifiFee: true,
  hasWaste: true,
  wasteFee: true,
  moveInDate: true,
  moveOutDate: true,
  toLetPosted: true,
  notes: true,
} as const;

export type TenancyFields = {
  receiptNameOn: ReceiptNameOn;
  nameEn: string;
  nameBn: string | null;
  gender: Gender | null;
  language: ReceiptLanguage;
  phone: string;
  rentAmount: number;
  meterType: MeterType;
  meterNumber: string | null;
  hasWifi: boolean;
  wifiFee: number | null;
  hasWaste: boolean;
  wasteFee: number | null;
  moveInDate: Date;
  moveOutDate: Date | null;
  toLetPosted: boolean;
  notes: string | null;
};

export type NewTenancy = TenancyFields & {
  flatId: string;
  mainTenancyId: string | null;
};

export function findFlat(flatId: string) {
  return prisma.flat.findUnique({ where: { id: flatId }, select: { id: true } });
}

// The main tenant of a flat is the ACTIVE tenancy that is not a sublet. There is at most one.
export function findActiveMainTenancyInFlat(flatId: string) {
  return prisma.tenancy.findFirst({
    where: { flatId, status: "ACTIVE", mainTenancyId: null },
    select: { id: true, nameEn: true },
  });
}

export function findTenancyBasics(id: string) {
  return prisma.tenancy.findUnique({
    where: { id },
    select: { id: true, flatId: true, status: true, mainTenancyId: true },
  });
}

// The language a new receipt starts in when the admin does not choose one
export async function findTenancyLanguage(id: string): Promise<ReceiptLanguage | undefined> {
  const tenancy = await prisma.tenancy.findUnique({ where: { id }, select: { language: true } });
  return tenancy?.language;
}

export function findEditableTenancy(id: string) {
  return prisma.tenancy.findUnique({ where: { id }, select: editableSelect });
}

export function findTenancyDetail(id: string) {
  return prisma.tenancy.findUnique({ where: { id }, select: detailSelect });
}

export function listTenancies(filter: { flatId?: string; status?: TenancyStatus }) {
  return prisma.tenancy.findMany({
    where: filter,
    select: summarySelect,
    orderBy: [{ flat: { code: "asc" } }, { moveInDate: "desc" }],
  });
}

// The tenancy and its audit row are saved together or not at all
export function createTenancyWithAudit(actorId: string, data: NewTenancy) {
  return prisma.$transaction(async (tx) => {
    const tenancy = await tx.tenancy.create({ data, select: detailSelect });
    await tx.auditLog.create({
      data: {
        actorId,
        entity: "TENANCY",
        entityId: tenancy.id,
        action: "CREATED",
        details: { flatId: data.flatId, mainTenancyId: data.mainTenancyId },
      },
      select: { id: true },
    });
    return tenancy;
  });
}

export function updateTenancyWithAudit(
  actorId: string,
  id: string,
  data: Partial<TenancyFields>,
  changes: FieldChanges,
) {
  return prisma.$transaction(async (tx) => {
    const tenancy = await tx.tenancy.update({ where: { id }, data, select: detailSelect });
    await tx.auditLog.create({
      data: { actorId, entity: "TENANCY", entityId: id, action: "UPDATED", details: changes },
      select: { id: true },
    });
    return tenancy;
  });
}

// Everything that decides whether a tenant can be deleted, and their files to remove from storage
export function findTenancyForDelete(id: string) {
  return prisma.tenancy.findUnique({
    where: { id },
    select: {
      nameEn: true,
      mainTenancyId: true,
      flat: { select: { code: true } },
      advance: { select: { id: true } },
      documents: { select: { storageKey: true } },
      _count: { select: { subTenancies: true, rentCharges: true, utilityBills: true } },
    },
  });
}

// Voided payments are counted too, because they stay in the history
export function countPaymentsOfTenancy(tenancyId: string) {
  return prisma.rentPayment.count({ where: { rentCharge: { tenancyId } } });
}

export type DeletedTenancyDetails = {
  nameEn: string;
  flatCode: string;
  mainTenancyId: string | null;
  rentChargesDeleted: number;
  documentsDeleted: number;
};

// The tenant's unpaid rent charges go first, then the tenant, together with the audit row.
// Their document and reminder rows are removed by the database itself (onDelete: Cascade).
// If a payment, advance, bill or sublet was added a moment ago, the database refuses and nothing changes.
export function deleteTenancyWithAudit(actorId: string, id: string, details: DeletedTenancyDetails) {
  return prisma.$transaction(async (tx) => {
    await tx.rentCharge.deleteMany({ where: { tenancyId: id } });
    await tx.tenancy.delete({ where: { id }, select: { id: true } });
    await tx.auditLog.create({
      data: { actorId, entity: "TENANCY", entityId: id, action: "DELETED", details },
      select: { id: true },
    });
  });
}
