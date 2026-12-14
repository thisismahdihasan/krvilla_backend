import { z } from "zod";
import { monthSchema } from "../../lib/month-schema";

const daySchema = z.iso.date().meta({ example: "2026-12-14" });
const timestampSchema = z.date().meta({ type: "string", format: "date-time" });
const reasonSchema = z.string().trim().min(3).max(500);

const billTypeSchema = z.enum(["ELECTRICITY", "WIFI", "WASTE"]).meta({
  id: "UtilityType",
  description: "ELECTRICITY: postpaid meter, amount typed in each month. WIFI and WASTE: made by the Generate button from the tenant's fees.",
});

export const billStatusSchema = z.enum(["PAID", "UNPAID"]).meta({
  id: "BillStatus",
  description: "Calculated, never stored. PAID: a payment that is not voided, or a bill set to 0 taka.",
});

// ADVANCE_ADJUSTMENT is not here: a bill is never paid from the advance
const paymentSourceSchema = z.enum(["CASH", "BKASH", "NAGAD"]);
const SOURCES_WITH_TRX_ID = ["BKASH", "NAGAD"];

export const listBillsQuerySchema = z.object({
  month: monthSchema.optional(),
  tenancyId: z.string().min(1).optional(),
  type: billTypeSchema.optional(),
  status: billStatusSchema.optional(),
});

export const billIdParamsSchema = z.object({ id: z.string().min(1) });

export const enterElectricityBodySchema = z
  .object({
    tenancyId: z.string().min(1).meta({ description: "The flat's main tenant, with a postpaid meter" }),
    month: monthSchema.meta({ description: "The bill's month. This month or earlier.", example: "2026-11" }),
    amount: z.number().int().min(1).max(1_000_000).meta({ description: "Taka, from the paper bill", example: 1350 }),
    palliBidyutLastDate: daySchema.meta({
      description:
        "The last day printed on Palli Bidyut's paper bill (after it a late fee is added). " +
        "The tenant is asked to pay a few days before it (a reminder setting) and never sees this date. " +
        "Must be in the 3 months after the bill's month.",
      example: "2027-01-05",
    }),
  })
  .meta({ id: "EnterElectricityBillBody" });

export const palliBidyutBodySchema = z
  .object({
    lastDate: daySchema.optional().meta({ description: "Fix the last day typed from the paper bill" }),
    paidOn: daySchema.nullable().optional().meta({
      description:
        "The day we paid this bill to Palli Bidyut ourselves (the \"জমা দিয়েছি\" button in Telegram). " +
        "null takes a wrong mark back. Cannot be in the future.",
      example: "2027-01-03",
    }),
  })
  .refine((body) => body.lastDate !== undefined || body.paidOn !== undefined, {
    message: "Send lastDate, paidOn or both",
  })
  .meta({ id: "PalliBidyutBody" });

export const changeBillAmountBodySchema = z
  .object({
    amount: z.number().int().min(0).max(1_000_000).meta({
      description: "New amount in taka. 0 cancels a bill entered by mistake (bills are never deleted).",
      example: 1530,
    }),
    reason: reasonSchema.meta({ example: "Typed 1350, the paper says 1530" }),
  })
  .meta({ id: "ChangeBillAmountBody" });

export const payBillBodySchema = z
  .object({
    source: paymentSourceSchema,
    paidOn: daySchema
      .optional()
      .meta({ description: "The day the money came. Leave empty for today (Dhaka time). Cannot be in the future." }),
    transactionRef: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{4,40}$/, "TrxID must be 4 to 40 letters and digits")
      .toUpperCase()
      .optional()
      .meta({
        description: "bKash or Nagad TrxID, copied from the app or SMS. Only a note: it is not checked with bKash. Saved in capital letters.",
        example: "9A7B6C5D4E",
      }),
    note: z.string().trim().min(1).max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.transactionRef && !SOURCES_WITH_TRX_ID.includes(data.source)) {
      ctx.addIssue({ code: "custom", path: ["transactionRef"], message: "A TrxID is only for bKash or Nagad payments" });
    }
  })
  .meta({ id: "PayBillBody" });

export const voidBillPaymentBodySchema = z
  .object({ reason: reasonSchema.meta({ example: "Marked the wrong flat as paid" }) })
  .meta({ id: "VoidBillPaymentBody" });

const adminSchema = z.object({ id: z.string(), name: z.string() });

const billTenancySchema = z.object({
  id: z.string(),
  nameEn: z.string(),
  nameBn: z.string().nullable(),
  flat: z.object({
    code: z.string().meta({ example: "2A" }),
    electricityBillId: z.string().nullable().meta({ description: "Palli Bidyut bill account number, to copy into bKash" }),
  }),
});

export const billPaymentSchema = z
  .object({
    id: z.string(),
    amount: z.number().int().meta({ description: "Always the whole bill" }),
    source: paymentSourceSchema,
    paidOn: daySchema,
    transactionRef: z.string().nullable(),
    note: z.string().nullable(),
    recordedBy: adminSchema,
    createdAt: timestampSchema,
    voided: z
      .object({ at: timestampSchema, reason: z.string(), by: adminSchema })
      .nullable()
      .meta({ description: "Set when the payment was voided. A voided payment does not count." }),
  })
  .meta({ id: "BillPayment" });

export const billSummarySchema = z
  .object({
    id: z.string(),
    type: billTypeSchema,
    month: monthSchema,
    tenancy: billTenancySchema,
    amount: z.number().int(),
    status: billStatusSchema,
    paidOn: daySchema.nullable().meta({ description: "Day of the payment that counts, empty while unpaid" }),
    note: z.string().nullable().meta({ description: "The reason of the last amount change, if any" }),
    palliBidyut: z
      .object({
        lastDate: daySchema.meta({ description: "Palli Bidyut's last day, from the paper bill" }),
        tenantDeadline: daySchema.meta({
          description: "The last day shown to the tenant: lastDate minus the electricityTenantDaysBefore setting",
          example: "2027-01-03",
        }),
        paidOn: daySchema.nullable().meta({ description: "The day we paid Palli Bidyut, empty until then" }),
      })
      .nullable()
      .meta({ description: "Electricity bills entered with Palli Bidyut's last date. Empty for wifi and waste." }),
  })
  .meta({ id: "UtilityBillSummary" });

export const billDetailSchema = billSummarySchema
  .extend({ payments: z.array(billPaymentSchema).meta({ description: "Oldest first, voided ones included" }) })
  .meta({ id: "UtilityBillDetail" });

export type ListBillsQuery = z.infer<typeof listBillsQuerySchema>;
export type EnterElectricityBody = z.infer<typeof enterElectricityBodySchema>;
export type PalliBidyutBody = z.infer<typeof palliBidyutBodySchema>;
export type ChangeBillAmountBody = z.infer<typeof changeBillAmountBodySchema>;
export type PayBillBody = z.infer<typeof payBillBodySchema>;
export type VoidBillPaymentBody = z.infer<typeof voidBillPaymentBodySchema>;
