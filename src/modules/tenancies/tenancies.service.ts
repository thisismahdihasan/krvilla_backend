import { BadRequestError, ConflictError, NotFoundError } from "../../lib/app-error";
import { dateFromDateOnly, dateOnlyFromDate } from "../../lib/date-only";
import { isForeignKeyViolation, isUniqueViolation } from "../../lib/prisma-errors";
import { deleteFilesQuietly } from "../../lib/r2";
import {
  countPaymentsOfTenancy,
  createTenancyWithAudit,
  deleteTenancyWithAudit,
  findActiveMainTenancyInFlat,
  findEditableTenancy,
  findFlat,
  findTenancyBasics,
  findTenancyDetail,
  findTenancyForDelete,
  listTenancies,
  updateTenancyWithAudit,
  type TenancyFields,
} from "./tenancies.repository";
import {
  assertCanDeleteTenancy,
  assertCanSubletUnder,
  assertNoActiveMainTenant,
  type ChangeValue,
  describeChanges,
  findBillProblems,
  findMoveOutProblems,
  resolveBills,
} from "./tenancies.rules";
import type { CreateTenancyBody, ListTenanciesQuery, UpdateTenancyBody } from "./tenancies.validation";

type TenancyDetailRow = NonNullable<Awaited<ReturnType<typeof findTenancyDetail>>>;
type TenancySummaryRow = Awaited<ReturnType<typeof listTenancies>>[number];

export async function getTenancies(query: ListTenanciesQuery) {
  const rows = await listTenancies(query);
  return rows.map(formatSummary);
}

export async function getTenancy(id: string) {
  const tenancy = await findTenancyDetail(id);
  if (!tenancy) {
    throw new NotFoundError("Tenant not found");
  }
  return formatDetail(tenancy);
}

export async function addTenancy(actorId: string, body: CreateTenancyBody) {
  if (!(await findFlat(body.flatId))) {
    throw new NotFoundError("Flat not found");
  }

  if (body.mainTenancyId) {
    await checkSubletTarget(body.mainTenancyId, body.flatId);
  } else {
    assertNoActiveMainTenant(await findActiveMainTenancyInFlat(body.flatId));
  }

  const bills = resolveBills(body);
  try {
    const tenancy = await createTenancyWithAudit(actorId, {
      flatId: body.flatId,
      mainTenancyId: body.mainTenancyId ?? null,
      receiptNameOn: body.receiptNameOn,
      nameEn: body.nameEn,
      nameBn: body.nameBn ?? null,
      gender: body.gender ?? null,
      language: body.language,
      phone: body.phone,
      rentAmount: body.rentAmount,
      meterType: body.meterType,
      meterNumber: body.meterNumber ?? null,
      ...bills,
      moveInDate: dateFromDateOnly(body.moveInDate),
      moveOutDate: null,
      toLetPosted: false,
      notes: body.notes ?? null,
    });
    return formatDetail(tenancy);
  } catch (error) {
    // Two admins adding a main tenant to the same flat at the same moment: the database lets only one in
    if (isUniqueViolation(error)) {
      throw new ConflictError("This flat already has an active main tenant");
    }
    throw error;
  }
}

export async function editTenancy(actorId: string, id: string, body: UpdateTenancyBody) {
  const current = await findEditableTenancy(id);
  if (!current) {
    throw new NotFoundError("Tenant not found");
  }
  if (body.receiptNameOn === "MAIN_TENANT" && current.mainTenancyId === null) {
    throw new BadRequestError("Only a sublet tenant can have the main tenant's name on the receipt");
  }

  const after = applyChanges(current, body);
  const problems = [
    ...findBillProblems(after).map((problem) => problem.message),
    ...findMoveOutProblems({ ...comparableDays(after), status: current.status, toLetPosted: after.toLetPosted }),
  ];
  if (problems.length > 0) {
    throw new BadRequestError(problems.join(". "));
  }

  const changes = describeChanges(comparable(current), comparable(after));
  if (Object.keys(changes).length === 0) {
    return getTenancy(id);
  }
  return formatDetail(await updateTenancyWithAudit(actorId, id, after, changes));
}

// For a tenant added by mistake. Only the SUPER_ADMIN can call it (see the route).
// Their unpaid rent charges and documents go with them, files in storage included.
export async function removeTenancy(actorId: string, id: string) {
  const tenancy = await findTenancyForDelete(id);
  if (!tenancy) {
    throw new NotFoundError("Tenant not found");
  }
  assertCanDeleteTenancy({
    paymentCount: await countPaymentsOfTenancy(id),
    hasAdvance: tenancy.advance !== null,
    utilityBillCount: tenancy._count.utilityBills,
    subletCount: tenancy._count.subTenancies,
  });

  try {
    await deleteTenancyWithAudit(actorId, id, {
      nameEn: tenancy.nameEn,
      flatCode: tenancy.flat.code,
      mainTenancyId: tenancy.mainTenancyId,
      rentChargesDeleted: tenancy._count.rentCharges,
      documentsDeleted: tenancy.documents.length,
    });
  } catch (error) {
    // Someone recorded a payment or added a sublet tenant at the same moment
    if (isForeignKeyViolation(error)) {
      throw new ConflictError("Something was just added to this tenant, so it was not deleted. Check again.");
    }
    throw error;
  }

  // Only after the rows are gone, so the database never points to a missing file
  await deleteFilesQuietly(tenancy.documents.map((document) => document.storageKey));
}

async function checkSubletTarget(mainTenancyId: string, flatId: string) {
  const main = await findTenancyBasics(mainTenancyId);
  if (!main) {
    throw new NotFoundError("Main tenant not found");
  }
  assertCanSubletUnder(main, flatId);
}

// Fields missing from the request keep their current value. null clears an optional field.
// Clearing the move-out day also takes the to-let sign down: there is no move-out to put it up for.
function applyChanges(current: TenancyFields, body: UpdateTenancyBody): TenancyFields {
  const moveOutDate = body.moveOutDate === undefined ? current.moveOutDate : dateOrNull(body.moveOutDate);
  const bills = resolveBills({
    hasWifi: body.hasWifi ?? current.hasWifi,
    wifiFee: body.wifiFee === undefined ? current.wifiFee : body.wifiFee,
    hasWaste: body.hasWaste ?? current.hasWaste,
    wasteFee: body.wasteFee === undefined ? current.wasteFee : body.wasteFee,
  });
  return {
    receiptNameOn: body.receiptNameOn ?? current.receiptNameOn,
    nameEn: body.nameEn ?? current.nameEn,
    nameBn: body.nameBn === undefined ? current.nameBn : body.nameBn,
    gender: body.gender === undefined ? current.gender : body.gender,
    language: body.language ?? current.language,
    phone: body.phone ?? current.phone,
    rentAmount: body.rentAmount ?? current.rentAmount,
    meterType: body.meterType ?? current.meterType,
    meterNumber: body.meterNumber === undefined ? current.meterNumber : body.meterNumber,
    ...bills,
    moveInDate: body.moveInDate ? dateFromDateOnly(body.moveInDate) : current.moveInDate,
    moveOutDate,
    toLetPosted: body.toLetPosted ?? (moveOutDate === null ? false : current.toLetPosted),
    notes: body.notes === undefined ? current.notes : body.notes,
  };
}

function dateOrNull(day: string | null) {
  return day === null ? null : dateFromDateOnly(day);
}

// Dates become "2026-12-01" so two dates on the same day count as equal
function comparableDays(fields: { moveInDate: Date; moveOutDate: Date | null }) {
  return {
    moveInDate: dateOnlyFromDate(fields.moveInDate),
    moveOutDate: fields.moveOutDate ? dateOnlyFromDate(fields.moveOutDate) : null,
  };
}

function comparable(fields: TenancyFields): Record<string, ChangeValue> {
  return { ...fields, ...comparableDays(fields) };
}

function formatSummary(row: TenancySummaryRow) {
  return { ...row, moveInDate: dateOnlyFromDate(row.moveInDate) };
}

function formatDetail(row: TenancyDetailRow) {
  return {
    ...row,
    moveInDate: dateOnlyFromDate(row.moveInDate),
    moveOutDate: row.moveOutDate ? dateOnlyFromDate(row.moveOutDate) : null,
  };
}
