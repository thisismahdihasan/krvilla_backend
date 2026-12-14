import type { Request, Response } from "express";
import { getCurrentUser } from "../../middleware/require-auth";
import { previewDigest, sendDigestNow } from "./reminders.service";
import { formatSettings, getReminderSettings, updateReminderSettings } from "./reminders.settings.service";
import { updateSettingsBodySchema } from "./reminders.validation";

export async function getSettings(_req: Request, res: Response) {
  res.json(formatSettings(await getReminderSettings()));
}

export async function patchSettings(req: Request, res: Response) {
  res.json(await updateReminderSettings(updateSettingsBodySchema.parse(req.body), getCurrentUser(res).role));
}

export async function getPreview(_req: Request, res: Response) {
  res.json(await previewDigest());
}

export async function postSendNow(req: Request, res: Response) {
  res.json(await sendDigestNow(`${req.protocol}://${req.host}`));
}
