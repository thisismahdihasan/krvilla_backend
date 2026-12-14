import { z } from "zod";
import { monthSchema } from "../../lib/month-schema";

const languageSchema = z.enum(["BN", "EN"]).optional();

export const monthlyMessageQuerySchema = z.object({
  tenancyId: z.string().min(1).meta({ description: "The flat's main tenant" }),
  month: monthSchema.optional().meta({ description: "Leave empty for this month (Dhaka time)" }),
  // Text, because a query string has no true or false. Only "true" adds the electricity bills.
  withElectricity: z.enum(["true", "false"]).optional().meta({
    description:
      "\"true\" adds every electricity bill of the tenant that is still unpaid (the \"+ current bill\" button), " +
      "each on its own line with its own month, because the paper bill comes a month late. " +
      "With none unpaid it changes nothing. electricity.available in the answer says whether there is one to add.",
  }),
  lang: languageSchema.meta({ description: "Message language. Leave empty for the tenant's language." }),
  stage: z.enum(["FIRST", "REMINDER", "OVERDUE"]).optional().meta({
    description:
      "FIRST (default): the month's bill, sent on the 1st. REMINDER: \"একটু মনে করিয়ে দিচ্ছি\" with the days left " +
      "until the month's last day to pay (8 at first), sent 2 days before it. OVERDUE: \"the time has passed\", " +
      "polite but firm, sent 3 days after it. The days are reminder settings.",
  }),
});

export const billMessageParamsSchema = z.object({ id: z.string().min(1).meta({ description: "The utility bill's id" }) });

export const billMessageQuerySchema = z.object({
  lang: languageSchema.meta({ description: "Message language. Leave empty for the tenant's language." }),
  stage: z.enum(["NEW", "REMINDER"]).optional().meta({
    description:
      "NEW (default): the bill when it is entered. REMINDER (electricity only): \"একটু মনে করিয়ে দিচ্ছি\" " +
      "with the days left until the tenant's last day. Needs Palli Bidyut's last date on the bill.",
  }),
});

export const receiptMessageParamsSchema = z.object({ id: z.string().min(1).meta({ description: "The rent payment's id" }) });

export const receiptMessageQuerySchema = z.object({
  lang: languageSchema.meta({
    description: "Message and receipt language. Leave empty for the language chosen when the payment was recorded.",
  }),
});

export type MonthlyMessageQuery = z.infer<typeof monthlyMessageQuerySchema>;
export type BillMessageQuery = z.infer<typeof billMessageQuerySchema>;
export type ReceiptMessageQuery = z.infer<typeof receiptMessageQuerySchema>;

// Response shapes, for Swagger

const messageTenantSchema = z.object({
  id: z.string(),
  nameEn: z.string(),
  nameBn: z.string().nullable(),
  flatCode: z.string().meta({ example: "2A" }),
});

const sendableSchema = {
  language: z.enum(["BN", "EN"]),
  text: z.string().meta({
    description: "The message, ready to send. The \"Copy message\" button for Imo copies this.",
    example: [
      "*K.R Villa*",
      "Dear Karim,",
      "",
      "December 2026 | Flat 2A",
      "",
      "Rent: Tk 8,500",
      "Waste collection: Tk 100",
      "━━━━━━━━━━",
      "*Total: Tk 8,600*",
      "",
      "Please make the payment by the 8th.",
      "",
      "Thank you.",
      "K.R Villa | 01880230924",
    ].join("\n"),
  }),
  whatsappLink: z.string().meta({
    description: "wa.me link that opens WhatsApp with the tenant's number and this text. The admin taps Send.",
    example: "https://wa.me/8801712345678?text=*K.R%20Villa*%0ADear%20Karim%2C",
  }),
};

const messageItemSchema = z.object({
  type: z.enum(["RENT", "WASTE", "WIFI", "ELECTRICITY"]),
  month: z.string().meta({
    description: "The month the item belongs to. Rent, waste and wifi: the message's month. Electricity: the bill's own month.",
    example: "2026-11",
  }),
  amount: z.number().int().meta({ description: "Taka still unpaid", example: 8500 }),
});

export const monthlyMessageSchema = z
  .object({
    tenancy: messageTenantSchema,
    month: z.string().meta({ example: "2026-12" }),
    stage: z.enum(["FIRST", "REMINDER", "OVERDUE"]),
    items: z.array(messageItemSchema).meta({
      description: "Only unpaid amounts, in this order: rent, waste, wifi, then electricity bills oldest first",
    }),
    total: z.number().int().meta({ example: 8600 }),
    electricity: z
      .object({
        available: z.boolean().meta({
          description: "The tenant has at least one unpaid electricity bill (any month). Show the \"+\" button only when true.",
        }),
        included: z.boolean(),
      })
      .meta({ description: "The \"+ current bill\" option" }),
    ...sendableSchema,
  })
  .meta({ id: "MonthlyTenantMessage" });

export const billMessageSchema = z
  .object({
    tenancy: messageTenantSchema,
    billId: z.string(),
    type: z.enum(["ELECTRICITY", "WIFI", "WASTE"]),
    month: z.string().meta({ example: "2026-12" }),
    amount: z.number().int().meta({ example: 1200 }),
    stage: z.enum(["NEW", "REMINDER"]),
    tenantDeadline: z.string().nullable().meta({
      description: "Electricity: the last day shown to the tenant. Empty when the bill has no Palli Bidyut last date.",
      example: "2027-01-03",
    }),
    ...sendableSchema,
  })
  .meta({ id: "BillTenantMessage" });

export const receiptMessageSchema = z
  .object({
    tenancy: messageTenantSchema,
    paymentId: z.string(),
    month: z.string().meta({ example: "2026-12" }),
    amount: z.number().int().meta({ example: 5000 }),
    receiptLink: z.string().meta({ description: "The receipt PDF in the message's language" }),
    ...sendableSchema,
  })
  .meta({ id: "ReceiptTenantMessage" });
