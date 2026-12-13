import { ConflictError } from "../../lib/app-error";

// Rules for undoing "Mark as left", kept free of the database so they are easy to test.

type UndoLeaveCheck = {
  status: "ACTIVE" | "LEFT";
  // The main tenant's status for a sublet tenant, null for a main tenant
  mainTenancyStatus: "ACTIVE" | "LEFT" | null;
  // Another main tenant living in the flat now, null when the flat is free (always null for a sublet tenant)
  otherMainTenantInFlat: { nameEn: string } | null;
};

export function assertCanUndoLeave(check: UndoLeaveCheck) {
  if (check.status !== "LEFT") {
    throw new ConflictError("This tenant has not left, so there is nothing to undo");
  }
  if (check.mainTenancyStatus === "LEFT") {
    throw new ConflictError("Their main tenant has left too. Bring the main tenant back first.");
  }
  if (check.otherMainTenantInFlat) {
    throw new ConflictError(
      `${check.otherMainTenantInFlat.nameEn} now lives in this flat as the main tenant, so this tenant cannot be brought back`,
    );
  }
}
