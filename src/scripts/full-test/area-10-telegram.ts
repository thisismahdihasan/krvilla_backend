import { expectOk, expectStatus } from "./api-client";
import { check, need, startArea, step } from "./scoreboard";
import type { TestState } from "./test-state";

type Settings = { digestHour: number };

// 10. The owner's Telegram bot: change a setting and put it back, preview today's message,
// and send it once for real, so the owner sees it in Telegram. It runs last, so the message shows the test data.
export async function testTelegram(state: TestState) {
  startArea("10. Telegram");
  const api = state.superAdmin;
  let savedHour: number | null = null;

  await step("Read the reminder settings", async () => {
    const response = await api.get<Settings>("/api/v1/reminders/settings");
    expectOk(response, "Reading the settings");
    savedHour = response.body.digestHour;
    return `daily message at ${savedHour}:00`;
  });

  await step("A wrong hour (25) is refused", async () => {
    expectStatus(await api.patch("/api/v1/reminders/settings", { digestHour: 25 }), 400, "Hour 25");
  });

  await step("Change the daily hour, then put it back", async () => {
    const original = need(savedHour, "the saved hour");
    const changedHour = (original + 1) % 24;
    const changed = await api.patch<Settings>("/api/v1/reminders/settings", { digestHour: changedHour });
    expectOk(changed, "Changing the hour");
    check(changed.body.digestHour === changedHour, "The new hour was not saved");

    const restored = await api.patch<Settings>("/api/v1/reminders/settings", { digestHour: original });
    expectOk(restored, "Putting the hour back");
    check(restored.body.digestHour === original, "The hour was not put back");
  });

  await step("Preview today's Telegram message", async () => {
    const response = await api.get<{ empty: boolean; text: string }>("/api/v1/reminders/preview");
    expectOk(response, "Reading the preview");
    // Karim moves out in 5 days, so there is always something to say
    check(!response.body.empty && response.body.text.length > 0, "The preview is empty, but Karim moves out in 5 days");
  });

  await step("Send today's message to Telegram now (one real message)", async () => {
    const response = await api.post<{ sent: boolean }>("/api/v1/reminders/send-now");
    expectOk(response, "Sending now");
    check(response.body.sent, "Nothing was sent");
    return "check Telegram";
  });
}
