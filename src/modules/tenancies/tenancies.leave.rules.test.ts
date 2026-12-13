import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ConflictError } from "../../lib/app-error";
import { assertCanUndoLeave } from "./tenancies.leave.rules";

describe("assertCanUndoLeave", () => {
  const leftMainTenant = { status: "LEFT" as const, mainTenancyStatus: null, otherMainTenantInFlat: null };

  it("brings back a main tenant when the flat is free", () => {
    assert.doesNotThrow(() => assertCanUndoLeave(leftMainTenant));
  });

  it("refuses a tenant who has not left", () => {
    assert.throws(() => assertCanUndoLeave({ ...leftMainTenant, status: "ACTIVE" }), ConflictError);
  });

  it("refuses when another main tenant lives in the flat now", () => {
    assert.throws(
      () => assertCanUndoLeave({ ...leftMainTenant, otherMainTenantInFlat: { nameEn: "Rahim" } }),
      ConflictError,
    );
  });

  it("brings back a sublet tenant only under an ACTIVE main tenant", () => {
    assert.doesNotThrow(() => assertCanUndoLeave({ ...leftMainTenant, mainTenancyStatus: "ACTIVE" }));
    assert.throws(() => assertCanUndoLeave({ ...leftMainTenant, mainTenancyStatus: "LEFT" }), ConflictError);
  });
});
