import { BadRequestError } from "../../lib/app-error";

// A payment cannot be dated in the future. Days are text like "2026-12-13".
export function assertNotInFuture(paidOn: string, today: string) {
  if (paidOn > today) {
    throw new BadRequestError(`The payment day ${paidOn} is in the future`);
  }
}
