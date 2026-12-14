import { dateFromDateOnly, dateOnlyFromDate, dayOfMonth } from "../../lib/date-only";
import { hourInDhaka, thisMonthInDhaka, todayInDhaka } from "../../lib/dhaka-time";
import { sendMessage } from "../../lib/telegram";
import { addMonths } from "../reports/reports.rules";
import { monthOf, monthStart } from "../rent-charges/rent-charges.rules";
import { requireOwnerChat, sendDigestToOwner } from "../telegram/telegram.send";
import { buildTodaysDigest, loadDigestData } from "./reminders.digest.service";
import {
  claimDailyDigest,
  claimMonthlySummary,
  claimSnooze,
  findOrCreateBotState,
  releaseDailyDigest,
  releaseMonthlySummary,
  setSnooze,
} from "./reminders.repository";
import { buildMonthSummary, monthSummaryText } from "./reminders.summary";
import { getReminderSettings } from "./reminders.settings.service";

// The hourly check, called by the GitHub Action (Render's free plan has no timer of its own).
// Each part runs once: two checks at the same moment cannot both send, because each part is "claimed"
// in the database first. If Telegram cannot be reached, the claim is taken back and the next check tries again.
//
// 1. The daily message, at the hour in the settings (or the first check after it)
// 2. A snoozed daily message, at the first check after its time
// 3. Last month's summary, at the daily hour on the 1st (or up to the 7th, if the checks were down)

// The summary is not sent late after the first week, it would only confuse
const SUMMARY_LAST_DAY = 7;

export async function runTick(apiOrigin: string, now = new Date()): Promise<string[]> {
  const done: string[] = [];
  const today = todayInDhaka(now);
  const hour = hourInDhaka(now);
  const [settings, state] = await Promise.all([getReminderSettings(), findOrCreateBotState()]);

  const sentToday = state.digestSentOn !== null && dateOnlyFromDate(state.digestSentOn) === today;
  if (hour >= settings.digestHour && !sentToday) {
    if (await claimDailyDigest(dateFromDateOnly(today))) {
      try {
        const sent = await sendDigestToOwner(await buildTodaysDigest(now), apiOrigin);
        done.push(sent ? "daily message sent" : "nothing needs attention today, nothing sent");
      } catch (error) {
        await releaseDailyDigest(state.digestSentOn);
        throw error;
      }
    }
  } else if (state.snoozedUntil && state.snoozedUntil <= now) {
    if (await claimSnooze(state.snoozedUntil)) {
      try {
        const sent = await sendDigestToOwner(await buildTodaysDigest(now), apiOrigin);
        done.push(sent ? "snoozed message sent again" : "snooze ended, nothing left to send");
      } catch (error) {
        await setSnooze(state.snoozedUntil);
        throw error;
      }
    }
  }

  const lastMonth = addMonths(thisMonthInDhaka(now), -1);
  const summarySent = state.summarySentForMonth !== null && monthOf(state.summarySentForMonth) === lastMonth;
  if (dayOfMonth(today) <= SUMMARY_LAST_DAY && hour >= settings.digestHour && !summarySent) {
    if (await claimMonthlySummary(monthStart(lastMonth))) {
      try {
        done.push((await sendMonthSummary(today, lastMonth)) ? "monthly summary sent" : "no rent last month, no summary");
      } catch (error) {
        await releaseMonthlySummary(state.summarySentForMonth);
        throw error;
      }
    }
  }
  return done;
}

async function sendMonthSummary(today: string, month: string): Promise<boolean> {
  const data = await loadDigestData(today);
  const summary = buildMonthSummary(month, data.tenants, data.charges, data.bills);
  if (!summary) return false;
  await sendMessage(requireOwnerChat(), monthSummaryText(summary));
  return true;
}
