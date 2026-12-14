import { z } from "zod";
import { monthSchema } from "../../lib/month-schema";
import { rentChargeSummarySchema, rentPaymentSchema } from "../rent-charges/rent-charges.validation";

const daySchema = z.iso.date().meta({ example: "2026-12-01" });
const timestampSchema = z.date().meta({ type: "string", format: "date-time" });
const takaSchema = z.number().int().min(1).max(1_000_000);
const noteSchema = z.string().trim().min(1).max(500);
const reasonSchema = z.string().trim().min(3).max(500);

export const advanceStatusSchema = z.enum(["HELD", "ADJUSTED", "FORFEITED", "REFUNDED"]).meta({
  id: "AdvanceStatus",
  description:
    "HELD: we still hold it. ADJUSTED: it paid a month's rent (any leftover may have been given back). " +
    "FORFEITED: kept, because the tenant left without notice. " +
    "REFUNDED: given back (part may be kept, with a note), because the tenant paid the last month's rent as usual.",
});

export const tenancyAdvanceParamsSchema = z.object({ tenancyId: z.string().min(1) });

export const recordAdvanceBodySchema = z
  .object({
    amount: takaSchema.meta({ description: "Taka received as advance", example: 9000 }),
    receivedOn: daySchema.meta({ description: "The day the advance was paid. Cannot be in the future." }),
    note: noteSchema.optional(),
  })
  .meta({ id: "RecordAdvanceBody" });

// Only for a typing mistake while the advance is still HELD. null clears the note.
export const fixAdvanceBodySchema = z
  .object({
    amount: takaSchema.optional(),
    receivedOn: daySchema.optional(),
    note: noteSchema.nullable().optional(),
    reason: reasonSchema.meta({ example: "Typed 900 instead of 9000" }),
  })
  .refine((data) => data.amount !== undefined || data.receivedOn !== undefined || data.note !== undefined, {
    message: "Send at least one field to change: amount, receivedOn or note",
  })
  .meta({ id: "FixAdvanceBody" });

export const adjustAdvanceBodySchema = z
  .object({
    month: monthSchema.meta({ description: "The month whose rent the advance pays, usually the last month" }),
    adjustedOn: daySchema
      .optional()
      .meta({ description: "The day of the adjustment. Leave empty for today (Dhaka time). Cannot be in the future." }),
    refundAmount: z.number().int().min(0).max(1_000_000).optional().meta({
      description:
        "Taka given back from what is left of the advance after the rent. Leave empty to give all of it back. " +
        "Giving back less than what is left needs a note saying why the rest is kept.",
      example: 500,
    }),
    refundedOn: daySchema
      .optional()
      .meta({ description: "The day the money was given back. Leave empty for the adjustment day." }),
    note: reasonSchema.optional().meta({ example: "Kept 300 for a broken window" }),
    receiptLanguage: z
      .enum(["BN", "EN"])
      .optional()
      .meta({ description: "Language of the rent receipt. Leave empty for the tenant's language." }),
  })
  .meta({ id: "AdjustAdvanceBody" });

export const forfeitAdvanceBodySchema = z
  .object({
    reason: reasonSchema.meta({ example: "Left on 5 March without notice" }),
    forfeitedOn: daySchema
      .optional()
      .meta({ description: "Leave empty for today (Dhaka time). Cannot be in the future." }),
  })
  .meta({ id: "ForfeitAdvanceBody" });

export const refundAdvanceBodySchema = z
  .object({
    refundAmount: takaSchema.optional().meta({
      description:
        "Taka given back. Leave empty to give the whole advance back. " +
        "Giving back less needs a note saying why the rest is kept.",
      example: 9000,
    }),
    refundedOn: daySchema
      .optional()
      .meta({ description: "The day the money was given back. Leave empty for today (Dhaka time). Cannot be in the future." }),
    note: reasonSchema.optional().meta({ example: "Kept 500 for a broken window" }),
  })
  .meta({ id: "RefundAdvanceBody" });

// For voiding a wrong refund or a wrong forfeit
export const voidSettlementBodySchema = z
  .object({ reason: reasonSchema.meta({ example: "Typed 8000 instead of 9000" }) })
  .meta({ id: "VoidSettlementBody" });

export const advanceSchema = z
  .object({
    id: z.string(),
    tenancyId: z.string(),
    amount: z.number().int(),
    status: advanceStatusSchema,
    receivedOn: daySchema,
    settledOn: daySchema
      .nullable()
      .meta({ description: "The day it was adjusted, forfeited or refunded. Empty while HELD." }),
    note: z.string().nullable(),
    usedForRent: z.number().int().meta({
      description: "Calculated: taka of this advance that paid rent (its adjustment payment, unless voided)",
    }),
    refund: z
      .object({ amount: z.number().int(), on: daySchema })
      .nullable()
      .meta({
        description:
          "Money given back: the leftover after the rent (ADJUSTED), or the advance itself (REFUNDED). Otherwise null.",
      }),
    keptAmount: z.number().int().nullable().meta({
      description:
        "Taka of the advance we keep: all of it when FORFEITED, the part not given back when REFUNDED, " +
        "or the leftover not given back after an adjustment. Empty while HELD or when nothing is kept.",
    }),
    settledNote: z
      .string()
      .nullable()
      .meta({ description: "Why it was forfeited, or why part of the money was kept" }),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .meta({ id: "Advance" });

export const adjustAdvanceResultSchema = z
  .object({
    advance: advanceSchema,
    payment: rentPaymentSchema.meta({ description: "The rent payment made from the advance. It has its own receipt." }),
    charge: rentChargeSummarySchema.meta({ description: "The month after the adjustment" }),
  })
  .meta({ id: "AdjustAdvanceResult" });

export type RecordAdvanceBody = z.infer<typeof recordAdvanceBodySchema>;
export type FixAdvanceBody = z.infer<typeof fixAdvanceBodySchema>;
export type AdjustAdvanceBody = z.infer<typeof adjustAdvanceBodySchema>;
export type ForfeitAdvanceBody = z.infer<typeof forfeitAdvanceBodySchema>;
export type RefundAdvanceBody = z.infer<typeof refundAdvanceBodySchema>;
export type VoidSettlementBody = z.infer<typeof voidSettlementBodySchema>;
