import { ConflictError, NotFoundError } from "../../lib/app-error";
import { dateFromDateOnly, dateOnlyFromDate } from "../../lib/date-only";
import { todayInDhaka } from "../../lib/dhaka-time";
import { findTenancyForLeave, markLeftWithAudit } from "./tenancies.leave.repository";
import { pickLeaveDay } from "./tenancies.rules";
import { getTenancy } from "./tenancies.service";
import type { LeaveTenancyBody } from "./tenancies.validation";

// The "Mark as left" button. The tenant becomes LEFT for good: a person who comes back later gets a new record.
// From then on the "Generate this month's rent" button skips them, and the flat is free for a new main tenant.
// Old charges, payments, receipts, the advance and the documents all stay.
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
