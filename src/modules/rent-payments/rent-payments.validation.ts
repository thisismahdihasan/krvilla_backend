import { z } from "zod";
import { rentChargeDetailSchema, rentChargeSummarySchema, rentPaymentSchema } from "../rent-charges/rent-charges.validation";

// ADVANCE_ADJUSTMENT is not here: only the "Adjust from advance" button makes such a payment
const paymentSourceSchema = z.enum(["CASH", "BKASH", "NAGAD"]);

const SOURCES_WITH_TRX_ID = ["BKASH", "NAGAD"];

export const recordPaymentBodySchema = z
  .object({
    rentChargeId: z.string().min(1),
    amount: z.number().int().min(1).max(1_000_000).meta({ description: "Taka paid now", example: 5000 }),
    source: paymentSourceSchema,
    paidOn: z.iso
      .date()
      .optional()
      .meta({ description: "The day the money came. Leave empty for today (Dhaka time). Cannot be in the future." }),
    transactionRef: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{4,40}$/, "TrxID must be 4 to 40 letters and digits")
      .toUpperCase()
      .optional()
      .meta({
        description:
          "bKash or Nagad TrxID, copied from the app or SMS. Only a note: it is not checked with bKash. " +
          "Saved in capital letters. The same TrxID cannot be used twice on the same month.",
        example: "9A7B6C5D4E",
      }),
    note: z.string().trim().min(1).max(500).optional(),
    receiptLanguage: z.enum(["BN", "EN"]).optional().meta({
      description: "Language of the receipt. Leave empty for the tenant's language. The receipt link can still show the other language.",
    }),
  })
  .superRefine((data, ctx) => {
    if (data.transactionRef && !SOURCES_WITH_TRX_ID.includes(data.source)) {
      ctx.addIssue({
        code: "custom",
        path: ["transactionRef"],
        message: "A TrxID is only for bKash or Nagad payments",
      });
    }
  })
  .meta({ id: "RecordRentPaymentBody" });

export const paymentIdParamsSchema = z.object({ id: z.string().min(1) });

export const voidPaymentBodySchema = z
  .object({
    reason: z.string().trim().min(3).max(500).meta({ example: "Typed 8000 instead of 5000" }),
  })
  .meta({ id: "VoidRentPaymentBody" });

export const recordPaymentResultSchema = z
  .object({
    payment: rentPaymentSchema,
    charge: rentChargeSummarySchema.meta({ description: "The month after this payment: total paid and remaining" }),
  })
  .meta({ id: "RecordRentPaymentResult" });

export const voidPaymentResultSchema = rentChargeDetailSchema;

export type RecordPaymentBody = z.infer<typeof recordPaymentBodySchema>;
export type VoidPaymentBody = z.infer<typeof voidPaymentBodySchema>;
