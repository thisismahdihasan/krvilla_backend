import { z } from "zod";
import { findBillProblems, resolveBills } from "./tenancies.rules";

const statusSchema = z.enum(["ACTIVE", "LEFT"]);
const meterTypeSchema = z
  .enum(["PREPAID", "POSTPAID"])
  .meta({ description: "PREPAID is not tracked. POSTPAID bills are paid to us every month." });
const receiptNameOnSchema = z
  .enum(["TENANT", "MAIN_TENANT"])
  .meta({ description: "Whose name goes on the receipt. MAIN_TENANT is only allowed for a sublet tenant." });

const genderSchema = z
  .enum(["MALE", "FEMALE"])
  .meta({ description: "Bangla messages greet MALE as \"<name> ভাই\" and FEMALE as \"<name> আপু\". Empty: only the salam (\"আসসালামু আলাইকুম।\"), with no name." });

const languageSchema = z
  .enum(["BN", "EN"])
  .meta({ description: "Language of the tenant's messages and new receipts. Can still be changed for one message or payment." });

const nameEnSchema = z.string().trim().min(1).max(100).meta({ example: "Abdul Karim" });
const nameBnSchema = z.string().trim().min(1).max(100).meta({ example: "আব্দুল করিম" });
const phoneSchema = z
  .string()
  .trim()
  .regex(/^01[3-9]\d{8}$/, "Phone must be a Bangladesh mobile number like 01712345678")
  .meta({ example: "01712345678" });
const takaSchema = z.number().int().min(1).max(1_000_000);
const meterNumberSchema = z.string().trim().min(1).max(50).meta({ description: "Empty when unknown" });
const daySchema = z.iso.date().meta({ example: "2026-12-01" });
const notesSchema = z.string().trim().min(1).max(1000);

const feeDescription = "Required when the matching flag is true. Cleared when the flag is false.";

// Adds an error on the fee field when a service is on but its fee is missing
function checkBills(
  data: { hasWifi: boolean; wifiFee?: number | null; hasWaste: boolean; wasteFee?: number | null },
  ctx: z.RefinementCtx,
) {
  for (const problem of findBillProblems(resolveBills(data))) {
    ctx.addIssue({ code: "custom", path: [problem.field], message: problem.message });
  }
}

export const createTenancyBodySchema = z
  .object({
    flatId: z.string().min(1),
    mainTenancyId: z
      .string()
      .min(1)
      .optional()
      .meta({ description: "Only for a sublet tenant: the main tenant of the same flat" }),
    receiptNameOn: receiptNameOnSchema.default("TENANT"),
    nameEn: nameEnSchema,
    nameBn: nameBnSchema.optional(),
    gender: genderSchema.optional(),
    language: languageSchema.default("BN"),
    phone: phoneSchema,
    rentAmount: takaSchema.meta({ description: "Monthly rent in taka", example: 15000 }),
    meterType: meterTypeSchema,
    meterNumber: meterNumberSchema.optional(),
    hasWifi: z.boolean(),
    wifiFee: takaSchema.optional().meta({ description: feeDescription, example: 500 }),
    hasWaste: z.boolean(),
    wasteFee: takaSchema.optional().meta({ description: feeDescription, example: 100 }),
    moveInDate: daySchema,
    notes: notesSchema.optional(),
  })
  .superRefine((data, ctx) => {
    checkBills(data, ctx);
    if (data.receiptNameOn === "MAIN_TENANT" && !data.mainTenancyId) {
      ctx.addIssue({
        code: "custom",
        path: ["receiptNameOn"],
        message: "Only a sublet tenant can have the main tenant's name on the receipt",
      });
    }
  })
  .meta({ id: "CreateTenancyBody" });

// Every field is optional. null clears an optional field. The flat, main tenant and status cannot change here:
// a tenant leaves with the "Mark as left" endpoint.
export const updateTenancyBodySchema = z
  .object({
    receiptNameOn: receiptNameOnSchema.optional(),
    nameEn: nameEnSchema.optional(),
    nameBn: nameBnSchema.nullable().optional(),
    gender: genderSchema.nullable().optional(),
    language: languageSchema.optional(),
    phone: phoneSchema.optional(),
    rentAmount: takaSchema.optional().meta({ description: "Monthly rent in taka" }),
    meterType: meterTypeSchema.optional(),
    meterNumber: meterNumberSchema.nullable().optional(),
    hasWifi: z.boolean().optional(),
    wifiFee: takaSchema.nullable().optional().meta({ description: feeDescription }),
    hasWaste: z.boolean().optional(),
    wasteFee: takaSchema.nullable().optional().meta({ description: feeDescription }),
    moveInDate: daySchema.optional(),
    moveOutDate: daySchema.nullable().optional().meta({
      description:
        "Can be set any time, also ahead (the day the tenant will leave). null clears it, which also sets toLetPosted to false.",
    }),
    toLetPosted: z.boolean().optional().meta({ description: "True once the to-let sign is up. Needs a move-out day." }),
    notes: notesSchema.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: "Send at least one field to change" })
  .meta({ id: "UpdateTenancyBody" });

export const listTenanciesQuerySchema = z.object({
  flatId: z.string().min(1).optional(),
  status: statusSchema.optional(),
});

export const tenancyIdParamsSchema = z.object({ id: z.string().min(1) });

export const leaveTenancyBodySchema = z
  .object({
    moveOutDate: daySchema.optional().meta({
      description: "The day the tenant left. Leave empty to use the move-out day already saved. Cannot be in the future.",
    }),
  })
  .meta({ id: "LeaveTenancyBody" });

export const undoLeaveTenancyBodySchema = z
  .object({
    reason: z.string().trim().min(3).max(500).meta({ example: "Pressed Mark as left on the wrong tenant" }),
  })
  .meta({ id: "UndoLeaveTenancyBody" });

const personSchema = z.object({ id: z.string(), nameEn: z.string(), status: statusSchema });
const flatSchema = z.object({ id: z.string(), code: z.string().meta({ example: "1A" }) });
const timestampSchema = z.date().meta({ type: "string", format: "date-time" });

export const tenancySummarySchema = z
  .object({
    id: z.string(),
    status: statusSchema,
    flat: flatSchema,
    mainTenancyId: z.string().nullable().meta({ description: "Set only for a sublet tenant" }),
    nameEn: z.string(),
    nameBn: z.string().nullable(),
    phone: z.string(),
    rentAmount: z.number().int(),
    moveInDate: daySchema,
  })
  .meta({ id: "TenancySummary" });

export const tenancyDetailSchema = tenancySummarySchema
  .omit({ mainTenancyId: true })
  .extend({
    mainTenancy: personSchema.nullable().meta({ description: "Set only for a sublet tenant" }),
    subTenancies: z.array(personSchema),
    receiptNameOn: receiptNameOnSchema,
    gender: genderSchema.nullable(),
    language: languageSchema,
    meterType: meterTypeSchema,
    meterNumber: z.string().nullable(),
    hasWifi: z.boolean(),
    wifiFee: z.number().int().nullable(),
    hasWaste: z.boolean(),
    wasteFee: z.number().int().nullable(),
    moveOutDate: daySchema.nullable(),
    toLetPosted: z.boolean(),
    notes: z.string().nullable(),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .meta({ id: "TenancyDetail" });

export type CreateTenancyBody = z.infer<typeof createTenancyBodySchema>;
export type UpdateTenancyBody = z.infer<typeof updateTenancyBodySchema>;
export type ListTenanciesQuery = z.infer<typeof listTenanciesQuerySchema>;
export type LeaveTenancyBody = z.infer<typeof leaveTenancyBodySchema>;
export type UndoLeaveTenancyBody = z.infer<typeof undoLeaveTenancyBodySchema>;
