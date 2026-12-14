import type { Request, Response } from "express";
import { env } from "../../config/env";
import { AppError, UnauthorizedError } from "../../lib/app-error";
import { todayInDhaka } from "../../lib/dhaka-time";
import { isTelegramReady } from "../../lib/telegram";
import { runTick } from "../reminders/reminders.tick.service";
import { getBillMessage, getMonthlyMessage } from "../tenant-messages/tenant-messages.service";
import type { MessageTarget } from "./telegram.codes";
import { readWhatsappRedirect } from "./telegram.links";
import { sameText, webhookSecret, whatsappLinkKey } from "./telegram.secrets";
import { handleUpdate, setUpWebhook } from "./telegram.service";
import { telegramUpdateSchema } from "./telegram.validation";

// This API's own public address. Behind the hosting proxy it is the https address.
function apiOriginOf(req: Request): string {
  return `${req.protocol}://${req.host}`;
}

// POST /api/v1/telegram/setup (super admin, from Swagger)
export async function postSetup(req: Request, res: Response) {
  res.json(await setUpWebhook(apiOriginOf(req)));
}

// POST /api/v1/hooks/telegram: Telegram calls this for every message and button press.
// It always answers 200 once the secret matches, or Telegram would send the same update again and again.
export async function postTelegramUpdate(req: Request, res: Response) {
  if (!isTelegramReady()) {
    throw new AppError(503, "The Telegram bot is not set up");
  }
  if (!sameText(req.get("x-telegram-bot-api-secret-token"), webhookSecret())) {
    throw new UnauthorizedError("Not from Telegram");
  }
  const update = telegramUpdateSchema.safeParse(req.body);
  if (update.success) {
    try {
      await handleUpdate(update.data, apiOriginOf(req));
    } catch (error) {
      // Only the message: never the request, which could hold the bot's address
      console.error("Telegram update failed:", error instanceof Error ? error.message : "unknown error");
    }
  }
  res.json({ ok: true });
}

// POST /api/v1/hooks/tick: the hourly GitHub Action, with "Authorization: Bearer <CRON_SECRET>"
export async function postTick(req: Request, res: Response) {
  const secret = env.CRON_SECRET;
  if (!secret || secret.length < 32 || !isTelegramReady()) {
    throw new AppError(503, "Reminders are not set up: TELEGRAM_BOT_TOKEN and CRON_SECRET (32+ characters) are needed");
  }
  if (!sameText(req.get("authorization"), `Bearer ${secret}`)) {
    throw new UnauthorizedError("Wrong reminder password");
  }
  res.json({ done: await runTick(apiOriginOf(req)) });
}

// GET /api/v1/hooks/whatsapp: the WhatsApp buttons in Telegram open this, and it goes on to WhatsApp
// with the message written fresh. A message that is no longer needed (already paid) shows a short note instead.
export async function getWhatsappRedirect(req: Request, res: Response) {
  const target = readWhatsappRedirect(whatsappLinkKey(), req.query, todayInDhaka());
  const note = (status: number, text: string) => res.status(status).type("text/plain; charset=utf-8").send(text);

  if (target === null) {
    note(404, "লিংকটি কাজ করছে না। Telegram-এ /today লিখে নতুন লিংক নিন।");
    return;
  }
  if (target === "EXPIRED") {
    note(410, "এই লিংকের মেয়াদ শেষ হয়ে গেছে। Telegram-এ /today লিখে নতুন লিংক নিন।");
    return;
  }
  try {
    res.redirect(302, await whatsappLinkFor(target));
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    note(
      error.statusCode,
      `মেসেজ তৈরি করা যায়নি।\n\nকারণ: ${error.message}\n\nTelegram-এ /today লিখে বর্তমান কাজের তালিকা দেখুন।`,
    );
  }
}

const RENT_STAGES = { RENT_FIRST: "FIRST", RENT_REMINDER: "REMINDER", RENT_OVERDUE: "OVERDUE" } as const;

async function whatsappLinkFor(target: MessageTarget): Promise<string> {
  if ("billId" in target) {
    const stage = target.kind === "ELECTRICITY_REMINDER" ? "REMINDER" : "NEW";
    return (await getBillMessage(target.billId, { stage })).whatsappLink;
  }
  const message = await getMonthlyMessage({
    tenancyId: target.tenancyId,
    month: target.month,
    stage: RENT_STAGES[target.kind],
  });
  return message.whatsappLink;
}
