import { expectOk } from "./api-client";
import { check, need, startArea, step } from "./scoreboard";
import type { TestState } from "./test-state";

type Charge = { id: string; amountDue: number; tenancy: { id: string } };
type Bill = { id: string; type: string; amount: number; tenancy: { id: string } };
type GenerateResult = {
  createdCount: number;
  billsCreatedCount: number;
  charges: Charge[];
  bills: Bill[];
};

// 3. The month's charges: the Generate button makes rent and the wifi and waste bills,
// pressing it twice makes nothing double, and a sublet tenant gets no rent of their own
export async function testCharges(state: TestState) {
  startArea("3. Generate this month's charges");
  const api = state.superAdmin;
  let firstRun: GenerateResult | null = null;

  await step("Generate this month's rent, wifi and waste", async () => {
    const response = await api.post<GenerateResult>("/api/v1/rent-charges/generate", { month: state.thisMonth });
    expectOk(response, "Generate");
    firstRun = response.body;

    const karimId = need(state.karimId, "Karim");
    const rinaId = need(state.rinaId, "Rina");
    const karimCharge = chargeOf(response.body, karimId);
    const rinaCharge = chargeOf(response.body, rinaId);
    check(karimCharge?.amountDue === 8500, `Karim's rent should be 8500, got ${karimCharge?.amountDue}`);
    check(rinaCharge?.amountDue === 8000, `Rina's rent should be 8000, got ${rinaCharge?.amountDue}`);
    state.karimChargeId = karimCharge.id;
    state.rinaChargeId = rinaCharge.id;
    return `${response.body.createdCount} rent and ${response.body.billsCreatedCount} bills made`;
  });

  await step("Wifi and waste bills come from each tenant's fees", async () => {
    const result = need(firstRun, "the Generate result");
    const karimId = need(state.karimId, "Karim");
    const rinaId = need(state.rinaId, "Rina");
    const karimWifi = billOf(result, karimId, "WIFI");
    const karimWaste = billOf(result, karimId, "WASTE");
    check(karimWifi?.amount === 500, `Karim's wifi bill should be 500, got ${karimWifi?.amount}`);
    check(karimWaste?.amount === 100, `Karim's waste bill should be 100, got ${karimWaste?.amount}`);
    check(billOf(result, rinaId, "WASTE")?.amount === 150, "Rina's waste bill should be 150");
    check(!billOf(result, rinaId, "WIFI"), "Rina has no wifi, so she should get no wifi bill");
    state.karimWifiBillId = karimWifi.id;
    state.karimWasteBillId = karimWaste.id;
  });

  await step("The sublet tenant gets no rent or bills of their own", async () => {
    const result = need(firstRun, "the Generate result");
    const subletId = need(state.subletId, "the sublet tenant");
    check(!chargeOf(result, subletId), "The sublet tenant got a rent charge");
    check(!result.bills.some((bill) => bill.tenancy.id === subletId), "The sublet tenant got a bill");
  });

  await step("Pressing Generate again makes nothing double", async () => {
    const response = await api.post<GenerateResult>("/api/v1/rent-charges/generate", { month: state.thisMonth });
    expectOk(response, "Second Generate");
    check(response.body.createdCount === 0, `The second press made ${response.body.createdCount} rent charges`);
    check(response.body.billsCreatedCount === 0, `The second press made ${response.body.billsCreatedCount} bills`);
    const karimId = need(state.karimId, "Karim");
    const karimCharges = response.body.charges.filter((charge) => charge.tenancy.id === karimId);
    check(karimCharges.length === 1, `Karim has ${karimCharges.length} rent charges this month instead of 1`);
  });

  await step("The test admin can also press Generate", async () => {
    const admin = need(state.admin, "the admin login");
    const response = await admin.post<GenerateResult>("/api/v1/rent-charges/generate", { month: state.thisMonth });
    expectOk(response, "Generate as admin");
    check(response.body.createdCount === 0, "Generate as admin made new charges");
  });
}

function chargeOf(result: GenerateResult, tenancyId: string) {
  return result.charges.find((charge) => charge.tenancy.id === tenancyId);
}

function billOf(result: GenerateResult, tenancyId: string, type: string) {
  return result.bills.find((bill) => bill.tenancy.id === tenancyId && bill.type === type);
}
