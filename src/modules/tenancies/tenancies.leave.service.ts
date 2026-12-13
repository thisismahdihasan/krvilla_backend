import { ConflictError, NotFoundError } from "../../lib/app-error";
import { dateFromDateOnly, dateOnlyFromDate } from "../../lib/date-only";
import { todayInDhaka } from "../../lib/dhaka-time";
import { isUniqueViolation } from "../../lib/prisma-errors";
import {
  findTenancyForLeave,
  findTenancyForUndoLeave,
  markLeftWithAudit,
  undoLeftWithAudit,
} from "./tenancies.leave.repository";
import { assertCanUndoLeave } from "./tenancies.leave.rules";
import { findActiveMainTenancyInFlat } from "./tenancies.repository";
import { pickLeaveDay } from "./tenancies.rules";
import { getTenancy } from "./tenancies.service";
import type { LeaveTenancyBody, UndoLeaveTenancyBody } from "./tenancies.validation";

// The "Mark as left" button. A person who comes back later gets a new record.
// From then on the "Generate this month's rent" button skips them, and the flat is free for a new main tenant.
// Old charges, payments, receipts, the advance and the documents all stay.
// A mistake can be undone by the SUPER_ADMIN (undoMarkAsLeft below).
export async function markTenancyLeft(actorId: string, id: string, body: LeaveTenancyBody) {
  const tenancy = await findTenancyForLeave(id);
  if (!tenancy) {
    throw new NotFoundError("Tenant not found");
  }

  const savedMoveOutDay = tenancy.moveOutDate ? dateOnlyFromDate(tenancy.moveOutDate) : null;
  const moveOutDay = pickLeaveDay(
    {
      status: tenancy.status,
      activeSubletCount: tenancy._count.subTenancies,
      moveInDate: dateOnlyFromDate(tenancy.moveInDate),
      savedMoveOutDate: savedMoveOutDay,
      advanceStatus: tenancy.advance?.status ?? null,
    },
    body.moveOutDate,
    todayInDhaka(),
  );

  const marked = await markLeftWithAudit(actorId, id, dateFromDateOnly(moveOutDay), {
    moveOutDate: { from: savedMoveOutDay, to: moveOutDay },
  });
  if (!marked) {
    throw new ConflictError("This tenant was just marked as left by someone else");
  }
  return getTenancy(id);
}

// SUPER_ADMIN only: "Mark as left" was pressed by mistake, so the tenant becomes ACTIVE again, with a reason.
// Safe because nothing was deleted when they left. A main tenant comes back only if no other main tenant
// lives in the flat now. A sublet tenant comes back only under an ACTIVE main tenant, so undo the main tenant first.
// The move-out day stays (clear it with an edit if needed), and money records are not touched.
export async function undoMarkAsLeft(actorId: string, id: string, body: UndoLeaveTenancyBody) {
  const tenancy = await findTenancyForUndoLeave(id);
  if (!tenancy) {
    throw new NotFoundError("Tenant not found");
  }

  const isMainTenant = tenancy.mainTenancyId === null;
  assertCanUndoLeave({
    status: tenancy.status,
    mainTenancyStatus: tenancy.mainTenancy?.status ?? null,
    otherMainTenantInFlat: isMainTenant ? await findActiveMainTenancyInFlat(tenancy.flatId) : null,
  });

  try {
    const undone = await undoLeftWithAudit(actorId, id, body.reason);
    if (!undone) {
      throw new ConflictError("This tenant was just brought back by someone else");
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Another main tenant was just added to this flat, so this tenant cannot be brought back");
    }
    throw error;
  }
  return getTenancy(id);
}
