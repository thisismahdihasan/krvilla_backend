import type { Prisma } from "../../generated/prisma/client";
import type { TenantMessageKind } from "../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";

// Reminder settings and the bot's own memory. Each is one row with the id "main",
// made with the default values the first time it is read.

const SETTINGS_ID = "main";

const settingsSelect = {
  digestHour: true,
  snoozeOptions: true,
  rentLastDay: true,
  rentReminderDaysBefore: true,
  rentOverdueDaysAfter: true,
  rentPhoneDaysAfter: true,
  electricityTenantDaysBefore: true,
  electricityReminderDaysBefore: true,
} as const;

export function findOrCreateSettings() {
  return prisma.reminderSetting.upsert({
    where: { id: SETTINGS_ID },
    create: {},
    update: {},
    select: settingsSelect,
  });
}

// The row always exists here: the settings are read (and made) before they are changed
export function saveSettings(data: Prisma.ReminderSettingUpdateInput) {
  return prisma.reminderSetting.update({ where: { id: SETTINGS_ID }, data, select: settingsSelect });
}

const stateSelect = { digestSentOn: true, snoozedUntil: true, electricityHiddenOn: true, summarySentForMonth: true } as const;

export function findOrCreateBotState() {
  return prisma.botState.upsert({ where: { id: SETTINGS_ID }, create: {}, update: {}, select: stateSelect });
}

// Marks today's daily message as sent, but only if no one else did it first.
// Returns false when it was already sent today (two checks running at the same moment send it once).
export async function claimDailyDigest(today: Date): Promise<boolean> {
  const { count } = await prisma.botState.updateMany({
    where: { id: SETTINGS_ID, OR: [{ digestSentOn: null }, { digestSentOn: { not: today } }] },
    data: { digestSentOn: today, snoozedUntil: null },
  });
  return count === 1;
}

// Takes the claim back when Telegram could not be reached, so the next hourly check tries again
export function releaseDailyDigest(previous: Date | null) {
  return prisma.botState.update({ where: { id: SETTINGS_ID }, data: { digestSentOn: previous }, select: { id: true } });
}

export function setSnooze(until: Date | null) {
  return prisma.botState.update({ where: { id: SETTINGS_ID }, data: { snoozedUntil: until }, select: { id: true } });
}

// Clears a snooze that has come due. Returns false when another check cleared it first.
export async function claimSnooze(until: Date): Promise<boolean> {
  const { count } = await prisma.botState.updateMany({
    where: { id: SETTINGS_ID, snoozedUntil: until },
    data: { snoozedUntil: null },
  });
  return count === 1;
}

export async function claimMonthlySummary(month: Date): Promise<boolean> {
  const { count } = await prisma.botState.updateMany({
    where: { id: SETTINGS_ID, OR: [{ summarySentForMonth: null }, { summarySentForMonth: { not: month } }] },
    data: { summarySentForMonth: month },
  });
  return count === 1;
}

export function releaseMonthlySummary(previous: Date | null) {
  return prisma.botState.update({
    where: { id: SETTINGS_ID },
    data: { summarySentForMonth: previous },
    select: { id: true },
  });
}

// "আজ বিল আসেনি": hides the "electricity bill not entered" part for the rest of the day
export function hideElectricityFor(today: Date) {
  return prisma.botState.update({ where: { id: SETTINGS_ID }, data: { electricityHiddenOn: today }, select: { id: true } });
}

// "পাঠিয়েছি": the admin sent this WhatsApp message. Pressing it twice keeps the first day.
export function markMessageSent(tenancyId: string, kind: TenantMessageKind, month: Date, sentOn: Date) {
  return prisma.tenantMessageSend.upsert({
    where: { tenancyId_kind_month: { tenancyId, kind, month } },
    create: { tenancyId, kind, month, sentOn },
    update: {},
    select: { id: true },
  });
}
