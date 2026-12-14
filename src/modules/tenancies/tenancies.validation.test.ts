import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createTenancyBodySchema, updateTenancyBodySchema } from "./tenancies.validation";

const validTenant = {
  flatId: "flat-1",
  nameEn: "Abdul Karim",
  phone: "01712345678",
  rentAmount: 15000,
  meterType: "PREPAID",
  hasWifi: true,
  wifiFee: 500,
  hasWaste: true,
  wasteFee: 100,
  moveInDate: "2026-12-01",
};

function errorFields(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return result.error?.issues.map((issue) => issue.path.join(".")) ?? [];
}

describe("createTenancyBodySchema", () => {
  it("accepts a normal main tenant", () => {
    const result = createTenancyBodySchema.safeParse(validTenant);
    assert.equal(result.success, true);
    assert.equal(result.data?.receiptNameOn, "TENANT");
  });

  it("refuses wifi without a wifi fee", () => {
    const result = createTenancyBodySchema.safeParse({ ...validTenant, wifiFee: undefined });
    assert.deepEqual(errorFields(result), ["wifiFee"]);
  });

  it("refuses a waste bill without a fee", () => {
    const result = createTenancyBodySchema.safeParse({ ...validTenant, wasteFee: undefined });
    assert.deepEqual(errorFields(result), ["wasteFee"]);
  });

  it("does not need a fee when the service is off", () => {
    const result = createTenancyBodySchema.safeParse({ ...validTenant, hasWifi: false, wifiFee: undefined });
    assert.equal(result.success, true);
  });

  it("refuses the main tenant's name on the receipt for a main tenant", () => {
    const result = createTenancyBodySchema.safeParse({ ...validTenant, receiptNameOn: "MAIN_TENANT" });
    assert.deepEqual(errorFields(result), ["receiptNameOn"]);
  });

  it("allows the main tenant's name on the receipt for a sublet tenant", () => {
    const result = createTenancyBodySchema.safeParse({
      ...validTenant,
      mainTenancyId: "main-1",
      receiptNameOn: "MAIN_TENANT",
    });
    assert.equal(result.success, true);
  });

  it("refuses a phone number that is not a Bangladesh mobile number", () => {
    const result = createTenancyBodySchema.safeParse({ ...validTenant, phone: "12345" });
    assert.deepEqual(errorFields(result), ["phone"]);
  });

  it("uses Bangla as the tenant's language unless English is chosen", () => {
    assert.equal(createTenancyBodySchema.safeParse(validTenant).data?.language, "BN");
    assert.equal(createTenancyBodySchema.safeParse({ ...validTenant, language: "EN" }).data?.language, "EN");
  });

  it("takes an optional gender, MALE or FEMALE only", () => {
    assert.equal(createTenancyBodySchema.safeParse({ ...validTenant, gender: "FEMALE" }).success, true);
    assert.deepEqual(errorFields(createTenancyBodySchema.safeParse({ ...validTenant, gender: "OTHER" })), ["gender"]);
  });

  it("refuses a rent of zero", () => {
    const result = createTenancyBodySchema.safeParse({ ...validTenant, rentAmount: 0 });
    assert.deepEqual(errorFields(result), ["rentAmount"]);
  });
});

describe("updateTenancyBodySchema", () => {
  it("refuses an empty change", () => {
    assert.equal(updateTenancyBodySchema.safeParse({}).success, false);
  });

  it("accepts null to clear an optional field", () => {
    assert.equal(updateTenancyBodySchema.safeParse({ nameBn: null }).success, true);
    assert.equal(updateTenancyBodySchema.safeParse({ gender: null }).success, true);
  });
});

describe("updateTenancyBodySchema move-out fields", () => {
  it("accepts a move-out day, clearing it with null, and the to-let flag", () => {
    assert.equal(updateTenancyBodySchema.safeParse({ moveOutDate: "2027-03-31", toLetPosted: true }).success, true);
    assert.equal(updateTenancyBodySchema.safeParse({ moveOutDate: null }).success, true);
  });

  it("refuses a move-out day that is not a real day", () => {
    assert.equal(updateTenancyBodySchema.safeParse({ moveOutDate: "2027-02-30" }).success, false);
  });
});
