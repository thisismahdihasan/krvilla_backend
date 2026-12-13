import { z } from "zod";
import { monthSchema } from "../rent-charges/rent-charges.validation";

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
});

export const incomeMonthSchema = incomeAmountsSchema
  .extend({ month: monthSchema })
  .meta({ id: "IncomeReportMonth" });

export const incomeReportSchema = z
  .object({
    from: monthSchema,
    to: monthSchema,
    months: z.array(incomeMonthSchema).meta({ description: "Every month in the range, newest first, also months with no money" }),
    totals: incomeAmountsSchema.meta({ description: "The whole range added up" }),
  })
  .meta({ id: "IncomeReport" });

export type IncomeReportQuery = z.infer<typeof incomeReportQuerySchema>;
