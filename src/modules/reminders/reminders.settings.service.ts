import { findOrCreateSettings, saveSettings } from "./reminders.repository";
import {
  assertValidSettings,
  DEFAULT_SNOOZE_OPTIONS,
  hourLabel,
  type ReminderSettings,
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

// The settings as Swagger shows them: with the Bangla words of the time and of every button
export function formatSettings(settings: ReminderSettings) {
  return {
    ...settings,
    digestTime: hourLabel(settings.digestHour),
    snoozeOptions: settings.snoozeOptions.map((option) => ({ ...option, label: snoozeLabel(option) })),
  };
}

// Only the settings sent are changed. The rent days are checked together with the ones not sent,
// so the order 1st < 8th <= 10th < 13th < 15th always holds.
export async function updateReminderSettings(body: UpdateSettingsBody) {
  const current = await getReminderSettings();
  assertValidSettings({ ...current, ...body });
  return formatSettings(toSettings(await saveSettings(body)));
}
