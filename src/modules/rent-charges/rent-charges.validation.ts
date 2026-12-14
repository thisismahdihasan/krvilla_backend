import { z } from "zod";
import { monthSchema } from "../../lib/month-schema";
import { billSummarySchema } from "../utility-bills/utility-bills.validation";

const daySchema = z.iso.date().meta({ example: "2026-12-10" });
const timestampSchema = z.date().meta({ type: "string", format: "date-time" });

export const rentStatusSchema = z.enum(["PAID", "PARTIAL", "UNPAID", "OVERDUE"]).meta({
  id: "RentStatus",
  description:
    "Calculated, never stored. PAID: nothing left. UNPAID: nothing paid yet and not past the 10th. " +
    "PARTIAL: some paid and not past the 10th. OVERDUE: money still left after the 10th.",
});

export const generateChargesBodySchema = z
  .object({
    month: monthSchema.optional().meta({ description: "Leave empty for this month (Dhaka time). At most next month." }),
  })
  .meta({ id: "GenerateRentChargesBody" });

export const listChargesQuerySchema = z.object({
  month: monthSchema.optional(),
  tenancyId: z.string().min(1).optional(),
  status: rentStatusSchema.optional(),
});

export const chargeIdParamsSchema = z.object({ id: z.string().min(1) });

export const changeAmountBodySchema = z
  .object({
    amountDue: z.number().int().min(0).max(1_000_000).meta({ example: 4000 }),
    reason: z
      .string()
      .trim()
      .min(3)
      .max(500)
      .meta({ example: "Moved in on the 16th, pays half this month" }),
  })
  .meta({ id: "ChangeRentAmountBody" });

const tenancySchema = z.object({
  id: z.string(),
  nameEn: z.string(),
  nameBn: z.string().nullable(),
  flat: z.object({ code: z.string().meta({ example: "2A" }) }),
});

export const rentChargeSummarySchema = z
  .object({
    id: z.string(),
    month: monthSchema,
    dueDate: daySchema,
    tenancy: tenancySchema,
    amountDue: z.number().int(),
    paidTotal: z.number().int().meta({ description: "Sum of the payments that are not voided" }),
    remaining: z.number().int(),
    status: rentStatusSchema,
    note: z.string().nullable().meta({ description: "The reason of the last amount change, if any" }),
  })
  .meta({ id: "RentChargeSummary" });

const adminSchema = z.object({ id: z.string(), name: z.string() });

export const rentPaymentSchema = z
  .object({
    id: z.string(),
    amount: z.number().int(),
    source: z.enum(["CASH", "BKASH", "NAGAD", "ADVANCE_ADJUSTMENT"]),
    paidOn: daySchema,
    transactionRef: z.string().nullable().meta({ description: "bKash or Nagad TrxID, only a note" }),
    note: z.string().nullable(),
    receiptLanguage: z.enum(["BN", "EN"]),
    recordedBy: adminSchema,
    createdAt: timestampSchema,
    voided: z
      .object({ at: timestampSchema, reason: z.string(), by: adminSchema })
      .nullable()
      .meta({ description: "Set when the payment was voided. A voided payment does not count." }),
    receiptPath: z.string().meta({
      description:
        "Link to the receipt PDF. Opens without login, so it can be sent to the tenant. Add ?lang=EN or ?lang=BN to switch language. " +
        "Add /png before the ? for the same receipt as a picture.",
      example: "/api/v1/receipts/Xq3v0mJ8sR2kT6yWb1nC4eH7uL9pA5dF0gZ2iK8oQ1s",
    }),
  })
  .meta({ id: "RentPayment" });

export const rentChargeDetailSchema = rentChargeSummarySchema
  .extend({ payments: z.array(rentPaymentSchema).meta({ description: "Oldest first, voided ones included" }) })
  .meta({ id: "RentChargeDetail" });

export const generateChargesResultSchema = z
  .object({
    month: monthSchema,
    createdCount: z.number().int().meta({ description: "New charges made by this call" }),
    charges: z.array(rentChargeSummarySchema).meta({ description: "Every charge of the month, old and new" }),
    billsCreatedCount: z.number().int().meta({ description: "New wifi and waste bills made by this call" }),
    bills: z
      .array(billSummarySchema)
      .meta({ description: "Every utility bill of the month, old and new, electricity included" }),
  })
  .meta({ id: "GenerateRentChargesResult" });

export type GenerateChargesBody = z.infer<typeof generateChargesBodySchema>;
export type ListChargesQuery = z.infer<typeof listChargesQuerySchema>;
export type ChangeAmountBody = z.infer<typeof changeAmountBodySchema>;
