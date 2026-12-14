import { z } from "zod";
import { monthSchema } from "../../lib/month-schema";

const takaSchema = z.number().int();

export const incomeReportQuerySchema = z.object({
  from: monthSchema.optional().meta({ description: "First month. Leave empty for 11 months before \"to\" (a year)." }),
  to: monthSchema.optional().meta({ description: "Last month. Leave empty for this month (Dhaka time)." }),
});

const incomeAmountsSchema = z.object({
  rent: z
    .object({ cash: takaSchema, bkash: takaSchema, nagad: takaSchema, total: takaSchema })
    .meta({ description: "Rent received by its payment day, voided payments left out" }),
  advanceReceived: takaSchema.meta({ description: "New advances received, by the day they were paid" }),
  totalReceived: takaSchema.meta({ description: "rent.total + advanceReceived: all new money that came in" }),
  advanceAdjusted: takaSchema.meta({
    description:
      "Rent paid from an advance that came in earlier. Not new money, so it is not in totalReceived " +
      "(it was already counted as advanceReceived in the month it came).",
  }),
  advanceRefunded: takaSchema.meta({
    description: "Advance money given back to tenants (leftover after an adjustment, or a full refund): money out",
  }),
  netReceived: takaSchema.meta({ description: "totalReceived minus advanceRefunded" }),
  advanceKept: takaSchema.meta({
    description:
      "Advance money we keep, in the month it was decided: a forfeited advance, or the part not given back " +
      "after a refund or an adjustment. Not new money (the advance was counted when it came), " +
      "but it shows what stays with us. Each one is listed in keptAdvances with its note.",
  }),
  billsCollected: z
    .object({
      electricity: takaSchema,
      wifi: takaSchema,
      waste: takaSchema,
      total: takaSchema,
      paidBy: z.object({ cash: takaSchema, bkash: takaSchema, nagad: takaSchema }),
    })
    .meta({
      description:
        "Utility bills tenants paid, by the day they paid, voided ones left out. By type, and how they paid (paidBy). " +
        "Not in totalReceived, because this money is passed on to Palli Bidyut, the wifi provider and the waste collector.",
    }),
});

const keptAdvanceSchema = z
  .object({
    month: monthSchema,
    decidedOn: z.iso.date().meta({ description: "The day it was forfeited, refunded or adjusted" }),
    amount: takaSchema.meta({ description: "Taka of the advance we keep" }),
    status: z.enum(["ADJUSTED", "FORFEITED", "REFUNDED"]),
    note: z.string().nullable().meta({ description: "Why it was kept" }),
    tenancy: z.object({ id: z.string(), nameEn: z.string(), flatCode: z.string().meta({ example: "1A" }) }),
  })
  .meta({ id: "KeptAdvance" });

export const incomeMonthSchema = incomeAmountsSchema
  .extend({ month: monthSchema })
  .meta({ id: "IncomeReportMonth" });

export const incomeReportSchema = z
  .object({
    from: monthSchema,
    to: monthSchema,
    months: z.array(incomeMonthSchema).meta({ description: "Every month in the range, newest first, also months with no money" }),
    totals: incomeAmountsSchema.meta({ description: "The whole range added up" }),
    keptAdvances: z
      .array(keptAdvanceSchema)
      .meta({ description: "Every advance we kept money from in the range, newest first, with the tenant, flat and note" }),
  })
  .meta({ id: "IncomeReport" });

export type IncomeReportQuery = z.infer<typeof incomeReportQuerySchema>;
