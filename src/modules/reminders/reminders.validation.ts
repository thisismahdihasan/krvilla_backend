import { z } from "zod";

const hourSchema = z.number().int().min(0).max(23);

// The same shape is used to read the saved buttons back from the database
export const snoozeOptionSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("AFTER_HOURS"), hours: z.number().int().min(1).max(12) }),
    z.object({ kind: z.literal("AT_HOUR"), hour: hourSchema }),
  ])
  .meta({
    id: "SnoozeOption",
    description: 'AFTER_HOURS: "১ ঘণ্টা পর" (hours 1-12). AT_HOUR: "বিকাল ৪টায়" (hour 0-23, today or tomorrow).',
    example: { kind: "AT_HOUR", hour: 16 },
  });

export const snoozeOptionsSchema = z.array(snoozeOptionSchema).max(3);

const daysSchema = z.number().int().min(1).max(10);

export const updateSettingsBodySchema = z
  .object({
    digestHour: hourSchema.meta({ description: "When the daily Telegram message comes, 0-23 (Dhaka time)", example: 9 }),
    snoozeOptions: snoozeOptionsSchema.meta({ description: "Up to 3 \"remind me later\" buttons, in this order" }),
    rentLastDay: z.number().int().min(3).max(20).meta({
      description:
        "Super admin only. The last day to pay rent, 3-20. The bill always goes on the 1st. " +
        "A month whose rent is already made keeps its own last day, so a change starts from the next month's bill.",
      example: 8,
    }),
    rentReminderDaysBefore: daysSchema.meta({
      description: "Super admin only. The friendly reminder goes this many days before the last day " +
        "(left out when that would be the 1st or before)",
      example: 2,
    }),
    rentOverdueDaysAfter: daysSchema.meta({
      description: "Super admin only. The \"time has passed\" message goes this many days after the last day",
      example: 3,
    }),
    rentPhoneDaysAfter: daysSchema.meta({
      description: "Super admin only. From this many days after the last day the bot says to phone " +
        "tenants who still have not paid (no more messages). Must be by the 28th.",
      example: 5,
    }),
    electricityTenantDaysBefore: z.number().int().min(0).max(10).meta({
      description: "The tenant's last day is this many days before Palli Bidyut's last date",
      example: 2,
    }),
    electricityReminderDaysBefore: z.number().int().min(1).max(10).meta({
      description: "The electricity reminder goes this many days before the tenant's last day",
      example: 2,
    }),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: "Send at least one setting to change" })
  .meta({ id: "UpdateReminderSettingsBody" });

export type UpdateSettingsBody = z.infer<typeof updateSettingsBodySchema>;

export const reminderSettingsSchema = z
  .object({
    digestHour: z.number().int(),
    digestTime: z.string().meta({ description: "digestHour in Bangla", example: "সকাল ৯" }),
    snoozeOptions: z.array(
      z.object({
        kind: z.enum(["AFTER_HOURS", "AT_HOUR"]),
        hours: z.number().int().optional(),
        hour: z.number().int().optional(),
        label: z.string().meta({ description: "The button's words", example: "বিকাল ৪টায়" }),
      }),
    ),
    rentLastDay: z.number().int(),
    rentReminderDaysBefore: z.number().int(),
    rentOverdueDaysAfter: z.number().int(),
    rentPhoneDaysAfter: z.number().int(),
    rentDays: z
      .object({
        lastDay: z.number().int(),
        reminderDay: z.number().int().nullable(),
        overdueDay: z.number().int(),
        phoneDay: z.number().int(),
      })
      .meta({
        description:
          "The days these settings give, for rent made from now on: bill on the 1st, reminder, last day, " +
          "\"time has passed\" message, phone call. reminderDay is null when it is left out.",
        example: { lastDay: 8, reminderDay: 6, overdueDay: 11, phoneDay: 13 },
      }),
    electricityTenantDaysBefore: z.number().int(),
    electricityReminderDaysBefore: z.number().int(),
  })
  .meta({ id: "ReminderSettings" });

// What the daily message would say right now, without sending it
export const digestPreviewSchema = z
  .object({
    empty: z.boolean().meta({ description: "true: nothing needs attention, so nothing would be sent" }),
    text: z.string().meta({ description: "The Telegram message (Telegram HTML)" }),
    buttons: z.array(z.array(z.string())).meta({ description: "The buttons' words, row by row" }),
  })
  .meta({ id: "ReminderDigestPreview" });

export const sendNowResultSchema = z
  .object({ sent: z.boolean().meta({ description: "false when nothing needed attention, so nothing was sent" }) })
  .meta({ id: "ReminderSendNowResult" });

export const tickResultSchema = z
  .object({
    done: z.array(z.string()).meta({ description: "What this check did, like \"daily message sent\"", example: [] }),
  })
  .meta({ id: "ReminderTickResult" });
