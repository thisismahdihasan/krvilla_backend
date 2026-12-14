import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import type { z } from "zod";
import { errorResponses, loggedIn } from "../docs/docs.common";
import { tickResultSchema } from "../reminders/reminders.validation";
import { setupResultSchema } from "./telegram.validation";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });

export function registerTelegramDocs(registry: OpenAPIRegistry) {
  registry.registerPath({
    tags: ["Reminders (Telegram)"],
    security: loggedIn,
    method: "post",
    path: "/api/v1/telegram/setup",
    summary:
      "Super admin. Tells Telegram where to send the bot's messages and button presses (this API), and adds the " +
      "/today command to the bot's menu. Run once after TELEGRAM_BOT_TOKEN is set on Render, and again if the " +
      "token or JWT_SECRET changes.",
    responses: {
      200: { description: "Connected", content: json(setupResultSchema) },
      ...errorResponses(401, 403, 502, 503),
    },
  });

  const machine = { tags: ["Machine endpoints"] };

  registry.registerPath({
    ...machine,
    method: "post",
    path: "/api/v1/hooks/telegram",
    summary:
      "Telegram calls this for every message and button press to the bot. Checked by the secret header that " +
      "/telegram/setup gave Telegram. Only the owner's chat is answered.",
    responses: { 200: { description: "Received" }, ...errorResponses(401, 503) },
  });

  registry.registerPath({
    ...machine,
    method: "post",
    path: "/api/v1/hooks/tick",
    summary:
      "The hourly GitHub Action calls this with \"Authorization: Bearer <CRON_SECRET>\". Sends the daily message at " +
      "its hour, a snoozed message when its time comes, and the monthly summary early in the month. " +
      "Safe to call more than once: each message goes out once.",
    responses: {
      200: { description: "What was sent", content: json(tickResultSchema) },
      ...errorResponses(401, 503),
    },
  });

  registry.registerPath({
    ...machine,
    method: "get",
    path: "/api/v1/hooks/whatsapp",
    summary:
      "The WhatsApp buttons in Telegram open this signed link (valid 2 days). It writes the tenant message " +
      "with today's amounts and goes on to WhatsApp. A note instead if the link is wrong, old, or the bill is paid.",
    responses: { 302: { description: "On to WhatsApp" }, 404: { description: "Wrong link" }, 410: { description: "Old link" } },
  });
}
