import { expectOk, expectStatus } from "./api-client";
import { check, need, startArea, step } from "./scoreboard";
import type { TestState } from "./test-state";

type MonthlyMessage = {
  stage: string;
  language: string;
  items: { type: string; amount: number }[];
  total: number;
  text: string;
  whatsappLink: string;
};

// 4. Tenant messages before anyone pays: the bill, the reminder and the overdue wordings, Bangla and English.
// Only WhatsApp links are built. Nothing is sent to any tenant.
// (The electricity message is tested with the electricity bill, the receipt message with the payments.)
export async function testMonthlyMessages(state: TestState) {
  startArea("4. Tenant messages (bill, reminder, overdue)");
  const texts = new Map<string, string>();

  for (const stage of ["FIRST", "REMINDER", "OVERDUE"]) {
    await step(`Karim's ${stageName(stage)} message in Bangla, with ভাই`, async () => {
      const karimId = need(state.karimId, "Karim");
      const message = await readMonthly(state, karimId, stage);
      check(message.stage === stage && message.language === "BN", `Got stage ${message.stage}, ${message.language}`);
      check(message.text.includes("*কে.আর ভিলা*"), "The bold কে.আর ভিলা header is missing");
      check(message.text.includes("ভাই"), "The greeting should call Karim ভাই");
      checkItems(message, { RENT: 8500, WASTE: 100, WIFI: 500 });
      checkWhatsappLink(message.whatsappLink);
      texts.set(stage, message.text);
    });
  }

  await step("The three wordings are different", async () => {
    const first = need(texts.get("FIRST"), "the 1st message");
    const reminder = need(texts.get("REMINDER"), "the reminder message");
    const overdue = need(texts.get("OVERDUE"), "the overdue message");
    check(first !== reminder && reminder !== overdue && first !== overdue, "Two stages have the same text");
  });

  await step("Rina's message in English (Dear ..., waste only)", async () => {
    const rinaId = need(state.rinaId, "Rina");
    const message = await readMonthly(state, rinaId, "FIRST");
    check(message.language === "EN", `Expected English, got ${message.language}`);
    check(message.text.includes("*K.R Villa*") && message.text.includes("Dear TEST Rina,"), "English header or greeting is wrong");
    checkItems(message, { RENT: 8000, WASTE: 150 });
    checkWhatsappLink(message.whatsappLink);
  });

  await step("A sublet tenant gets no monthly message (the main tenant pays)", async () => {
    const subletId = need(state.subletId, "the sublet tenant");
    const path = `/api/v1/messages/monthly?tenancyId=${subletId}&month=${state.thisMonth}`;
    expectStatus(await state.superAdmin.get(path), 400, "Monthly message for a sublet tenant");
  });
}

async function readMonthly(state: TestState, tenancyId: string, stage: string) {
  const path = `/api/v1/messages/monthly?tenancyId=${tenancyId}&month=${state.thisMonth}&stage=${stage}`;
  const response = await state.superAdmin.get<MonthlyMessage>(path);
  expectOk(response, "Reading the monthly message");
  return response.body;
}

// The message lists exactly these unpaid items, and its total adds them up
function checkItems(message: MonthlyMessage, expected: Record<string, number>) {
  for (const [type, amount] of Object.entries(expected)) {
    const item = message.items.find((line) => line.type === type);
    check(item?.amount === amount, `${type} should be ${amount}, got ${item?.amount ?? "nothing"}`);
  }
  check(message.items.length === Object.keys(expected).length, `Expected ${Object.keys(expected).length} items, got ${message.items.length}`);
  const sum = message.items.reduce((total, item) => total + item.amount, 0);
  check(message.total === sum, `Total ${message.total} does not add up to ${sum}`);
}

// A wa.me link opens WhatsApp with the tenant's number (880 + 01...) and the message filled in
export function checkWhatsappLink(link: string) {
  check(/^https:\/\/wa\.me\/8801[3-9]\d{8}\?text=/.test(link), "The WhatsApp link is not a wa.me link with a BD number");
}

function stageName(stage: string) {
  return stage === "FIRST" ? "1st-of-month" : stage === "REMINDER" ? "reminder" : "overdue";
}
