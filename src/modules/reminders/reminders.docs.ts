import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import type { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import {
  digestPreviewSchema,
  reminderSettingsSchema,
  sendNowResultSchema,
  updateSettingsBodySchema,
} from "./reminders.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

export function registerRemindersDocs(registry: OpenAPIRegistry) {
  const common = { tags: ["Reminders (Telegram)"], security: loggedIn };

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/reminders/settings",
    summary:
      "The reminder settings: the hour of the daily Telegram message (Dhaka time), the snooze buttons, " +
      "the rent days (bill on the 1st, last day to pay 8 at first, reminder 2 days before it, overdue message 3 days " +
      "after it, phone call 5 days after it; rentDays shows the days these give) " +
      "and the electricity days (tenant's last day = Palli Bidyut's last date minus N days; reminder M days before that).",
    responses: {
      200: { description: "The settings", content: json(reminderSettingsSchema) },
      ...errorResponses(401, 403),
    },
  });

  registry.registerPath({
    ...common,
    method: "patch",
    path: "/api/v1/reminders/settings",
    summary:
      "Change any of the reminder settings. Send only what changes. Only the super admin can change the rent days. " +
      "The last day to pay is 3-20, the phone call must come after the overdue message and by the 28th. " +
      "A month whose rent is already made keeps its own last day; a new last day starts from the next month's bill. " +
      "Up to 3 snooze buttons: " +
      '{"kind":"AFTER_HOURS","hours":1} gives "১ ঘণ্টা পর", {"kind":"AT_HOUR","hour":16} gives "বিকাল ৪টায়".',
    request: { body: { content: json(updateSettingsBodySchema) } },
    responses: {
      200: { description: "The settings after the change", content: json(reminderSettingsSchema) },
      ...errorResponses(400, 401, 403),
    },
  });

  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/v1/reminders/preview",
    summary: "What today's Telegram message would say right now, without sending it. Works before the bot is set up.",
    responses: {
      200: { description: "The message and its buttons", content: json(digestPreviewSchema) },
      ...errorResponses(401, 403),
    },
  });

  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/v1/reminders/send-now",
    summary:
      "Sends today's message to the owner's Telegram now, as a test. Does not change when the daily one goes out. " +
      "503 until TELEGRAM_BOT_TOKEN and TELEGRAM_OWNER_CHAT_ID are set on Render.",
    responses: {
      200: { description: "Whether a message went out", content: json(sendNowResultSchema) },
      ...errorResponses(401, 403, 503),
    },
  });
}
