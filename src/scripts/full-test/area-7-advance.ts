import { addDays } from "../../lib/date-only";
import { expectOk, expectStatus } from "./api-client";
import { check, need, startArea, step } from "./scoreboard";
import { isPdf } from "./test-files";
import type { TestState } from "./test-state";

type Advance = { status: string; keptAmount: number | null; refund: { amount: number } | null };
type AdjustResult = { advance: Advance; payment: { amount: number; source: string; receiptPath: string }; charge: { status: string } };
type Tenancy = { status: string; moveOutDate: string | null };

// 7. Advance and move-out.
// Karim: advance 9,000 is refunded (500 kept), the refund is voided, it is forfeited, the forfeit is voided: HELD again.
// Rina: advance 9,000 pays her 8,000 rent, 700 is given back and 300 kept; she is marked as left, brought back, and leaves.
export async function testAdvanceAndMoveOut(state: TestState) {
  startArea("7. Advance and move-out");
  await testKarimAdvance(state);
  await testRinaMoveOut(state);
}

async function testKarimAdvance(state: TestState) {
  const api = state.superAdmin;
  const path = (end = "") => `/api/v1/tenancies/${need(state.karimId, "Karim")}/advance${end}`;

  await step("Record Karim's advance of 9,000", async () => {
    const response = await api.post<Advance>(path(), { amount: 9000, receivedOn: state.today });
    expectOk(response, "Recording the advance");
    check(response.body.status === "HELD", `Expected HELD, got ${response.body.status}`);
  });

  await step("A sublet tenant's advance is refused (they pay the main tenant)", async () => {
    const subletId = need(state.subletId, "the sublet tenant");
    const response = await api.post(`/api/v1/tenancies/${subletId}/advance`, { amount: 3000, receivedOn: state.today });
    expectStatus(response, 400, "Sublet advance");
  });

  await step("Keeping part of a refund without a note is refused", async () => {
    expectStatus(await api.post(path("/refund"), { refundAmount: 8500 }), 400, "Refund without a note");
  });

  await step("Refund 8,500 and keep 500 with a note", async () => {
    const response = await api.post<Advance>(path("/refund"), { refundAmount: 8500, note: "TEST kept 500 for a broken window" });
    expectOk(response, "Refunding");
    check(response.body.status === "REFUNDED", `Expected REFUNDED, got ${response.body.status}`);
    check(response.body.keptAmount === 500, `Kept should be 500, got ${response.body.keptAmount}`);
  });

  await step("The test admin cannot void a refund (super admin only)", async () => {
    const admin = need(state.admin, "the admin login");
    expectStatus(await admin.post(path("/refund/void"), { reason: "TEST admin try" }), 403, "Admin voiding a refund");
  });

  await step("Super admin voids the refund (advance HELD again)", async () => {
    const response = await api.post<Advance>(path("/refund/void"), { reason: "TEST refund was a mistake" });
    expectOk(response, "Voiding the refund");
    check(response.body.status === "HELD", `Expected HELD, got ${response.body.status}`);
  });

  await step("Forfeit the advance (left without notice)", async () => {
    const response = await api.post<Advance>(path("/forfeit"), { reason: "TEST left without notice" });
    expectOk(response, "Forfeiting");
    check(response.body.status === "FORFEITED" && response.body.keptAmount === 9000, "Expected FORFEITED with 9000 kept");
  });

  await step("Super admin voids the forfeit (advance HELD again)", async () => {
    const response = await api.post<Advance>(path("/forfeit/void"), { reason: "TEST forfeit was a mistake" });
    expectOk(response, "Voiding the forfeit");
    check(response.body.status === "HELD", `Expected HELD, got ${response.body.status}`);
  });

  await step("Karim cannot be marked as left (sublet still lives here, advance held)", async () => {
    const karimId = need(state.karimId, "Karim");
    expectStatus(await api.post(`/api/v1/tenancies/${karimId}/leave`, { moveOutDate: state.today }), 409, "Karim leaving");
  });

  // A move-out day ahead can be saved any time. It also gives the Telegram test something to say on any day.
  await step("Save Karim's move-out day 5 days ahead", async () => {
    const karimId = need(state.karimId, "Karim");
    const moveOutDate = addDays(state.today, 5);
    const response = await api.patch<Tenancy>(`/api/v1/tenancies/${karimId}`, { moveOutDate });
    expectOk(response, "Saving the move-out day");
    check(response.body.moveOutDate === moveOutDate && response.body.status === "ACTIVE", "The move-out day was not saved");
  });
}

async function testRinaMoveOut(state: TestState) {
  const api = state.superAdmin;
  const rinaPath = (end: string) => `/api/v1/tenancies/${need(state.rinaId, "Rina")}${end}`;

  await step("Record Rina's advance of 9,000", async () => {
    expectOk(await api.post(rinaPath("/advance"), { amount: 9000, receivedOn: state.today }), "Recording the advance");
  });

  await step("Rina cannot leave while her advance is held", async () => {
    expectStatus(await api.post(rinaPath("/leave"), { moveOutDate: state.today }), 409, "Leaving with a held advance");
  });

  await step("Adjust the advance: pays 8,000 rent, gives back 700, keeps 300", async () => {
    need(state.rinaChargeId, "Rina's rent");
    const body = { month: state.thisMonth, refundAmount: 700, note: "TEST kept 300 for cleaning" };
    const response = await api.post<AdjustResult>(rinaPath("/advance/adjust"), body);
    expectOk(response, "Adjusting");
    const { advance, payment, charge } = response.body;
    check(advance.status === "ADJUSTED", `Expected ADJUSTED, got ${advance.status}`);
    check(advance.refund?.amount === 700 && advance.keptAmount === 300, "Expected 700 given back and 300 kept");
    check(payment.source === "ADVANCE_ADJUSTMENT" && payment.amount === 8000, "Expected an 8000 payment from the advance");
    check(charge.status === "PAID", `Rina's month should be PAID, got ${charge.status}`);

    const receipt = await api.download(payment.receiptPath);
    check(receipt.status === 200 && isPdf(receipt.bytes), `The advance receipt gave HTTP ${receipt.status}`);
  });

  await step("Mark Rina as left today", async () => {
    const response = await api.post<Tenancy>(rinaPath("/leave"), { moveOutDate: state.today });
    expectOk(response, "Marking as left");
    check(response.body.status === "LEFT", `Expected LEFT, got ${response.body.status}`);
  });

  await step("The test admin cannot undo Mark as left (super admin only)", async () => {
    const admin = need(state.admin, "the admin login");
    expectStatus(await admin.post(rinaPath("/undo-leave"), { reason: "TEST admin try" }), 403, "Admin undo");
  });

  await step("Super admin undoes Mark as left (with a reason)", async () => {
    const response = await api.post<Tenancy>(rinaPath("/undo-leave"), { reason: "TEST pressed on the wrong tenant" });
    expectOk(response, "Undoing");
    check(response.body.status === "ACTIVE", `Expected ACTIVE, got ${response.body.status}`);
  });

  await step("Mark Rina as left again", async () => {
    const response = await api.post<Tenancy>(rinaPath("/leave"), {});
    expectOk(response, "Marking as left with the saved day");
    check(response.body.status === "LEFT", `Expected LEFT, got ${response.body.status}`);
  });
}
