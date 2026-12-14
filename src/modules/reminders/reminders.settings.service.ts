import { ForbiddenError } from "../../lib/app-error";
import type { CurrentUser } from "../auth/auth.validation";
import { findOrCreateSettings, saveSettings } from "./reminders.repository";
import {
  assertValidSettings,
  DEFAULT_SNOOZE_OPTIONS,
  hourLabel,
  type ReminderSettings,
  rentDaysOf,
  snoozeLabel,
} from "./reminders.rules";
import { snoozeOptionsSchema, type UpdateSettingsBody } from "./reminders.validation";

type SettingsRow = Awaited<ReturnType<typeof findOrCreateSettings>>;

// The snooze buttons are saved as JSON. Anything unreadable falls back to the default buttons.
function toSettings(row: SettingsRow): ReminderSettings {
  const snooze = snoozeOptionsSchema.safeParse(row.snoozeOptions);
  return { ...row, snoozeOptions: snooze.success ? snooze.data : DEFAULT_SNOOZE_OPTIONS };
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  return toSettings(await findOrCreateSettings());
}

// The settings as Swagger shows them: with the Bangla words of the time and of every button,
// and the rent days they give (8 gives reminder 6, overdue 11, phone 13)
export function formatSettings(settings: ReminderSettings) {
  return {
    ...settings,
    digestTime: hourLabel(settings.digestHour),
    snoozeOptions: settings.snoozeOptions.map((option) => ({ ...option, label: snoozeLabel(option) })),
    rentDays: rentDaysOf(settings.rentLastDay, settings),
  };
}

// The rent days decide when tenants are asked for money, so only the super admin changes them
const RENT_SETTINGS = ["rentLastDay", "rentReminderDaysBefore", "rentOverdueDaysAfter", "rentPhoneDaysAfter"] as const;

// Only the settings sent are changed. The rent days are checked together with the ones not sent,
// so the reminder, the last day, the overdue message and the phone call always come in that order.
export async function updateReminderSettings(body: UpdateSettingsBody, role: CurrentUser["role"]) {
  const changesRentDays = RENT_SETTINGS.some((key) => body[key] !== undefined);
  if (changesRentDays && role !== "SUPER_ADMIN") {
    throw new ForbiddenError("Only the super admin can change the rent days");
  }
  const current = await getReminderSettings();
  assertValidSettings({ ...current, ...body });
  return formatSettings(toSettings(await saveSettings(body)));
}
