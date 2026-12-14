import { addDays } from "../../lib/date-only";
import { expectOk, expectStatus } from "./api-client";
import { check, need, startArea, step } from "./scoreboard";
import type { TestState } from "./test-state";

type Bill = {
  id: string;
  amount: number;
  status: string;
  palliBidyut: { lastDate: string; tenantDeadline: string; paidOn: string | null } | null;
  payments: { id: string; voided: object | null }[];
};
type BillMessage = { stage: string; tenantDeadline: string | null; whatsappLink: string };
type MonthlyMessage = { items: { type: string; month: string }[]; electricity: { included: boolean } };

// 6. Karim's electricity bill for last month: entered with Palli Bidyut's last date, its messages,
// an amount fix, a bKash payment that is voided, the cash payment, and our own payment to Palli Bidyut.
// Also pays Karim's waste bill, so the income report has a bill of each kind.
export async function testElectricity(state: TestState) {
  startArea("6. Electricity bill");
  const api = state.superAdmin;
  // Palli Bidyut's last date is always the 5th of next month: inside the allowed window, and still ahead
  const lastDate = `${state.nextMonth}-05`;

  await step("Enter last month's bill (1,350) with Palli Bidyut's last date", async () => {
    const karimId = need(state.karimId, "Karim");
    const body = { tenancyId: karimId, month: state.lastMonth, amount: 1350, palliBidyutLastDate: lastDate };
    const response = await api.post<Bill>("/api/v1/utility-bills/electricity", body);
    expectOk(response, "Entering the bill");
    state.electricityBillId = response.body.id;

    const daysBefore = await tenantDaysBefore(state);
    const expectedDeadline = addDays(lastDate, -daysBefore);
    check(response.body.palliBidyut?.lastDate === lastDate, "Palli Bidyut's last date was not saved");
    check(
      response.body.palliBidyut?.tenantDeadline === expectedDeadline,
      `The tenant's last day should be ${expectedDeadline} (${daysBefore} days before), got ${response.body.palliBidyut?.tenantDeadline}`,
    );
    return `tenant's last day ${expectedDeadline}`;
  });

  await step("The same month's bill twice is refused", async () => {
    const karimId = need(state.karimId, "Karim");
    const body = { tenancyId: karimId, month: state.lastMonth, amount: 1350, palliBidyutLastDate: lastDate };
    expectStatus(await api.post("/api/v1/utility-bills/electricity", body), 409, "Second bill for the month");
  });

  await step("A bill for a prepaid meter is refused", async () => {
    const rinaId = need(state.rinaId, "Rina");
    const body = { tenancyId: rinaId, month: state.lastMonth, amount: 900, palliBidyutLastDate: lastDate };
    expectStatus(await api.post("/api/v1/utility-bills/electricity", body), 400, "Bill for Rina's prepaid meter");
  });

  await testElectricityMessages(state);

  await step("Fix the amount while unpaid (1,350 to 1,530, with a reason)", async () => {
    const billId = need(state.electricityBillId, "the electricity bill");
    const response = await api.patch<Bill>(`/api/v1/utility-bills/${billId}/amount`, { amount: 1530, reason: "TEST paper says 1530" });
    expectOk(response, "Changing the amount");
    check(response.body.amount === 1530, `Amount should be 1530, got ${response.body.amount}`);
  });

  let bkashPaymentId: string | null = null;
  await step("Pay the bill by bKash", async () => {
    const bill = await payBill(state, { source: "BKASH", transactionRef: `TESTEL${state.runCode}` });
    bkashPaymentId = bill.payments.find((payment) => payment.voided === null)?.id ?? null;
  });

  await step("Changing the amount of a paid bill is refused", async () => {
    const billId = need(state.electricityBillId, "the electricity bill");
    expectStatus(await api.patch(`/api/v1/utility-bills/${billId}/amount`, { amount: 1600, reason: "TEST late" }), 409, "Change after pay");
  });

  await step("Void the bKash payment (bill is UNPAID again)", async () => {
    const paymentId = need(bkashPaymentId, "the bKash bill payment");
    const response = await api.post<Bill>(`/api/v1/utility-bills/payments/${paymentId}/void`, { reason: "TEST wrong flat" });
    expectOk(response, "Voiding the bill payment");
    check(response.body.status === "UNPAID", `Expected UNPAID after the void, got ${response.body.status}`);
  });

  await step("Pay the bill in cash", async () => {
    await payBill(state, { source: "CASH" });
  });

  await step("Mark that we paid Palli Bidyut (জমা দিয়েছি)", async () => {
    const billId = need(state.electricityBillId, "the electricity bill");
    const response = await api.patch<Bill>(`/api/v1/utility-bills/${billId}/palli-bidyut`, { paidOn: state.today });
    expectOk(response, "Marking Palli Bidyut paid");
    check(response.body.palliBidyut?.paidOn === state.today, "The Palli Bidyut paid day was not saved");
  });

  await step("Pay Karim's waste bill in cash (wifi stays unpaid)", async () => {
    const billId = need(state.karimWasteBillId, "Karim's waste bill");
    const response = await api.post<Bill>(`/api/v1/utility-bills/${billId}/pay`, { source: "CASH" });
    expectOk(response, "Paying the waste bill");
    check(response.body.status === "PAID", `Expected PAID, got ${response.body.status}`);
  });
}

async function testElectricityMessages(state: TestState) {
  const api = state.superAdmin;

  for (const stage of ["NEW", "REMINDER"]) {
    await step(`Electricity message to the tenant (${stage === "NEW" ? "new bill" : "reminder"})`, async () => {
      const billId = need(state.electricityBillId, "the electricity bill");
      const response = await api.get<BillMessage>(`/api/v1/messages/bills/${billId}?stage=${stage}`);
      expectOk(response, "Reading the electricity message");
      check(response.body.stage === stage, `Expected stage ${stage}, got ${response.body.stage}`);
      check(response.body.tenantDeadline !== null, "The message has no last day for the tenant");
    });
  }

  await step("Monthly message with “+ current bill” adds the electricity line", async () => {
    const karimId = need(state.karimId, "Karim");
    const path = `/api/v1/messages/monthly?tenancyId=${karimId}&month=${state.thisMonth}&withElectricity=true`;
    const response = await api.get<MonthlyMessage>(path);
    expectOk(response, "Reading the monthly message");
    check(response.body.electricity.included, "The electricity bill was not added");
    const line = response.body.items.find((item) => item.type === "ELECTRICITY");
    check(line?.month === state.lastMonth, `The electricity line should be for ${state.lastMonth}`);
  });
}

async function payBill(state: TestState, body: Record<string, unknown>) {
  const billId = need(state.electricityBillId, "the electricity bill");
  const response = await state.superAdmin.post<Bill>(`/api/v1/utility-bills/${billId}/pay`, body);
  expectOk(response, "Paying the bill");
  check(response.body.status === "PAID", `Expected PAID, got ${response.body.status}`);
  return response.body;
}

async function tenantDaysBefore(state: TestState): Promise<number> {
  const response = await state.superAdmin.get<{ electricityTenantDaysBefore: number }>("/api/v1/reminders/settings");
  expectOk(response, "Reading the reminder settings");
  return response.body.electricityTenantDaysBefore;
}
