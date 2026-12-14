import { dateOnlyFromDate } from "../../lib/date-only";
import { todayInDhaka } from "../../lib/dhaka-time";
import { monthOf, monthStart } from "../rent-charges/rent-charges.rules";
import { findDigestRows } from "./reminders.data.repository";
import { buildDigest, type Digest, type DigestData, digestStartMonth } from "./reminders.digest";
import { digestButtons } from "./reminders.digest-buttons";
import { digestText } from "./reminders.digest-text";
import { findOrCreateBotState } from "./reminders.repository";
import type { ReminderSettings } from "./reminders.rules";
import { getReminderSettings } from "./reminders.settings.service";

// Reads the database into plain data for the digest rules. Days become text like "2026-12-14".
export async function loadDigestData(today: string): Promise<DigestData> {
  const rows = await findDigestRows(monthStart(digestStartMonth(today)), monthStart(today.slice(0, 7)));
  const dayOrNull = (date: Date | null) => (date ? dateOnlyFromDate(date) : null);

  return {
    tenants: rows.tenancies.map((row) => ({
      id: row.id,
      // The owner reads Bangla, so the Bangla name when there is one
      name: row.nameBn ?? row.nameEn,
      phone: row.phone,
      flatCode: row.flat.code,
      status: row.status,
      meterType: row.meterType,
      moveInDate: row.moveInDate,
      moveOutDate: row.moveOutDate,
      toLetPosted: row.toLetPosted,
      electricityBillId: row.flat.electricityBillId,
    })),
    charges: rows.charges.map(({ dueDate, ...row }) => ({
      ...row,
      month: monthOf(row.month),
      lastDay: dateOnlyFromDate(dueDate),
    })),
    bills: rows.bills.map((row) => ({
      ...row,
      month: monthOf(row.month),
      palliBidyutLastDate: dayOrNull(row.palliBidyutLastDate),
      paidToPalliBidyutOn: dayOrNull(row.paidToPalliBidyutOn),
    })),
    sends: rows.sends.map((row) => ({ ...row, month: monthOf(row.month), sentOn: dateOnlyFromDate(row.sentOn) })),
    hasChargesThisMonth: rows.chargesThisMonth > 0,
  };
}

export type DigestMessage = {
  digest: Digest;
  settings: ReminderSettings;
  text: string;
  buttons: ReturnType<typeof digestButtons>;
};

// Today's message as it stands right now
export async function buildTodaysDigest(now = new Date()): Promise<DigestMessage> {
  const today = todayInDhaka(now);
  const [settings, state, data] = await Promise.all([
    getReminderSettings(),
    findOrCreateBotState(),
    loadDigestData(today),
  ]);
  const hidden = state.electricityHiddenOn !== null && dateOnlyFromDate(state.electricityHiddenOn) === today;
  const digest = buildDigest(data, settings, today, hidden);
  return { digest, settings, text: digestText(digest), buttons: digestButtons(digest, settings) };
}
