import { expectOk, expectStatus } from "./api-client";
import { checkWhatsappLink } from "./area-4-messages";
import { check, need, startArea, step } from "./scoreboard";
import { isPdf, isPng } from "./test-files";
import type { TestState } from "./test-state";

type Payment = { id: string; source: string; receiptLanguage: string; receiptPath: string; voided: object | null };
type ChargeSummary = { paidTotal: number; remaining: number; status: string };
type PaymentResult = { payment: Payment; charge: ChargeSummary };

// 5. Rent payments on Karim's 8,500: part in cash, the rest by bKash, a void, and the receipts.
// Receipt links open without login, so they are never printed in this public log.
export async function testPayments(state: TestState) {
  startArea("5. Payments and receipts");
  const api = state.superAdmin;
  const trxId = `TESTTRX${state.runCode}`;

  await step("Cash payment of 5,000 (part of the month)", async () => {
    const result = await pay(state, { amount: 5000, source: "CASH" });
    check(result.charge.remaining === 3500, `Remaining should be 3500, got ${result.charge.remaining}`);
    check(["PARTIAL", "OVERDUE"].includes(result.charge.status), `Status should be PARTIAL or OVERDUE, got ${result.charge.status}`);
    check(result.payment.receiptLanguage === "BN", "Karim's receipt should be in Bangla");
    state.cashPaymentId = result.payment.id;
    state.voidedReceiptPath = result.payment.receiptPath;
    return `status ${result.charge.status}`;
  });

  await step("bKash payment of 3,500 with TrxID, English receipt", async () => {
    const result = await pay(state, { amount: 3500, source: "BKASH", transactionRef: trxId, receiptLanguage: "EN" });
    check(result.charge.remaining === 0 && result.charge.status === "PAID", `Expected PAID, got ${result.charge.status}`);
    state.bkashPaymentId = result.payment.id;
    state.bkashReceiptPath = result.payment.receiptPath;
  });

  await step("Paying more than the month is refused", async () => {
    const chargeId = need(state.karimChargeId, "Karim's rent");
    const response = await api.post("/api/v1/rent-payments", { rentChargeId: chargeId, amount: 100, source: "CASH" });
    check(response.status === 400 || response.status === 409, `Overpaying should be refused, got HTTP ${response.status}`);
  });

  await step("Void the cash payment (with a reason)", async () => {
    const paymentId = need(state.cashPaymentId, "the cash payment");
    const response = await api.post<ChargeSummary>(`/api/v1/rent-payments/${paymentId}/void`, { reason: "TEST wrong amount" });
    expectOk(response, "Voiding");
    check(response.body.remaining === 5000, `After the void 5000 should be left, got ${response.body.remaining}`);
  });

  await step("Voiding the same payment twice is refused", async () => {
    const paymentId = need(state.cashPaymentId, "the cash payment");
    expectStatus(await api.post(`/api/v1/rent-payments/${paymentId}/void`, { reason: "TEST again" }), 409, "Second void");
  });

  await step("The same bKash TrxID twice in a month is refused", async () => {
    const chargeId = need(state.karimChargeId, "Karim's rent");
    const body = { rentChargeId: chargeId, amount: 100, source: "BKASH", transactionRef: trxId };
    expectStatus(await api.post("/api/v1/rent-payments", body), 409, "Same TrxID");
  });

  await step("Pay the 5,000 again in cash (month PAID)", async () => {
    const result = await pay(state, { amount: 5000, source: "CASH" });
    check(result.charge.status === "PAID", `Expected PAID, got ${result.charge.status}`);
  });

  await testReceipts(state);
}

async function pay(state: TestState, body: Record<string, unknown>) {
  const chargeId = need(state.karimChargeId, "Karim's rent");
  const response = await state.superAdmin.post<PaymentResult>("/api/v1/rent-payments", { rentChargeId: chargeId, ...body });
  expectOk(response, "Recording the payment");
  return response.body;
}

async function testReceipts(state: TestState) {
  const api = state.superAdmin;

  await step("bKash receipt opens as PDF, English and Bangla", async () => {
    const path = need(state.bkashReceiptPath, "the bKash receipt");
    for (const lang of ["EN", "BN"]) {
      const file = await api.download(`${path}?lang=${lang}`);
      check(file.status === 200 && isPdf(file.bytes), `The ${lang} receipt PDF gave HTTP ${file.status} ${file.contentType}`);
    }
  });

  await step("bKash receipt opens as a PNG picture (PAID stamp)", async () => {
    const path = need(state.bkashReceiptPath, "the bKash receipt");
    const file = await api.download(`${path}/png`);
    check(file.status === 200 && isPng(file.bytes), `The receipt picture gave HTTP ${file.status} ${file.contentType}`);
  });

  await step("Voided payment's receipt still opens (বাতিল / CANCELLED stamp)", async () => {
    const path = need(state.voidedReceiptPath, "the voided cash receipt");
    const pdf = await api.download(path);
    const png = await api.download(`${path}/png?lang=EN`);
    check(pdf.status === 200 && isPdf(pdf.bytes), `The voided receipt PDF gave HTTP ${pdf.status}`);
    check(png.status === 200 && isPng(png.bytes), `The voided receipt picture gave HTTP ${png.status}`);
  });

  await step("A made-up receipt link is refused", async () => {
    const file = await api.download(`/api/v1/receipts/${"x".repeat(43)}`);
    check(file.status === 404, `A made-up receipt should give HTTP 404, got ${file.status}`);
  });

  await step("Receipt message for WhatsApp (bKash payment)", async () => {
    const paymentId = need(state.bkashPaymentId, "the bKash payment");
    const response = await api.get<{ receiptLink: string; whatsappLink: string; text: string }>(
      `/api/v1/messages/receipts/${paymentId}`,
    );
    expectOk(response, "Reading the receipt message");
    check(response.body.receiptLink.includes("/api/v1/receipts/"), "The message has no receipt link");
    checkWhatsappLink(response.body.whatsappLink);
  });

  await step("A voided payment gets no receipt message", async () => {
    const paymentId = need(state.cashPaymentId, "the voided payment");
    expectStatus(await api.get(`/api/v1/messages/receipts/${paymentId}`), 409, "Receipt message of a voided payment");
  });
}
