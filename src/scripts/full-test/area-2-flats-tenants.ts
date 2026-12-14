import { expectOk, expectStatus } from "./api-client";
import { check, need, startArea, step } from "./scoreboard";
import { testPhoto } from "./test-files";
import type { TestState } from "./test-state";

type Flat = { id: string; side: string; code: string; electricityBillId: string | null };
type Floor = { id: string; number: number; flats: Flat[] };
type Building = { maxFloors: number; floors: Floor[] };
type Tenancy = {
  id: string;
  gender: string | null;
  language: string;
  receiptNameOn: string;
  subTenancies: { id: string }[];
};

// Fields every test tenant shares. Each tenant adds its own name, flat, phone, rent and bills.
// The phone numbers only go into WhatsApp links that are built, never opened, so nobody gets a message.
function tenantBody(state: TestState, extra: Record<string, unknown>) {
  return { moveInDate: `${state.lastMonth}-01`, notes: "Made by the Full test workflow", ...extra };
}

// 2. Flats and tenants: a test floor, the postpaid bill ID, tenants with gender, language and the phone rule,
// a sublet tenant, and an NID photo uploaded to Cloudflare R2
export async function testFlatsAndTenants(state: TestState) {
  startArea("2. Flats and tenants");
  const api = state.superAdmin;

  await step("Add a test floor (makes flats A and B)", async () => {
    const number = await findFreeFloorNumber(state);
    const response = await api.post<Floor>("/api/v1/building/floors", { number });
    expectOk(response, "Adding a floor");
    const flatA = response.body.flats.find((flat) => flat.side === "A");
    const flatB = response.body.flats.find((flat) => flat.side === "B");
    check(Boolean(flatA && flatB), "The new floor should have flats A and B");
    state.floorId = response.body.id;
    state.flatAId = flatA?.id ?? null;
    state.flatBId = flatB?.id ?? null;
    return `floor ${number}`;
  });

  const billId = `TEST${state.runCode}`;

  await step("Save flat A's postpaid bill ID", async () => {
    const flatId = need(state.flatAId, "flat A");
    const response = await api.patch<Flat>(`/api/v1/building/flats/${flatId}`, { electricityBillId: billId });
    expectOk(response, "Saving the bill ID");
    check(response.body.electricityBillId === billId, "The bill ID was not saved");
  });

  await step("The same bill ID on another flat is refused", async () => {
    const flatId = need(state.flatBId, "flat B");
    expectStatus(await api.patch(`/api/v1/building/flats/${flatId}`, { electricityBillId: billId }), 409, "Same bill ID");
  });

  await step("A phone number that is not a BD mobile is refused", async () => {
    const flatId = need(state.flatAId, "flat A");
    const body = tenantBody(state, {
      flatId,
      nameEn: "TEST Wrong Phone",
      phone: "01212345678",
      rentAmount: 8500,
      meterType: "POSTPAID",
      hasWifi: false,
      hasWaste: false,
    });
    expectStatus(await api.post("/api/v1/tenancies", body), 400, "Tenant with phone 012...");
  });

  await step("Add Karim to flat A (male, Bangla, wifi + waste, postpaid)", async () => {
    const flatId = need(state.flatAId, "flat A");
    const body = tenantBody(state, {
      flatId,
      nameEn: "TEST Karim",
      nameBn: "টেস্ট করিম",
      gender: "MALE",
      language: "BN",
      phone: "01700000001",
      rentAmount: 8500,
      meterType: "POSTPAID",
      hasWifi: true,
      wifiFee: 500,
      hasWaste: true,
      wasteFee: 100,
    });
    const response = await api.post<Tenancy>("/api/v1/tenancies", body);
    expectOk(response, "Adding Karim");
    check(response.body.gender === "MALE" && response.body.language === "BN", "Gender or language was not saved");
    state.karimId = response.body.id;
  });

  await step("Add Rina to flat B (female, English, waste only, prepaid)", async () => {
    const flatId = need(state.flatBId, "flat B");
    const body = tenantBody(state, {
      flatId,
      nameEn: "TEST Rina",
      gender: "FEMALE",
      language: "EN",
      phone: "01800000002",
      rentAmount: 8000,
      meterType: "PREPAID",
      hasWifi: false,
      hasWaste: true,
      wasteFee: 150,
    });
    const response = await api.post<Tenancy>("/api/v1/tenancies", body);
    expectOk(response, "Adding Rina");
    check(response.body.gender === "FEMALE" && response.body.language === "EN", "Gender or language was not saved");
    state.rinaId = response.body.id;
  });

  await step("A second main tenant in the same flat is refused", async () => {
    const flatId = need(state.flatAId, "flat A");
    need(state.karimId, "Karim");
    const body = tenantBody(state, {
      flatId,
      nameEn: "TEST Second Main",
      phone: "01900000003",
      rentAmount: 8500,
      meterType: "POSTPAID",
      hasWifi: false,
      hasWaste: false,
    });
    expectStatus(await api.post("/api/v1/tenancies", body), 409, "Second main tenant");
  });

  await step("Add a sublet tenant under Karim (receipt in Karim's name)", async () => {
    const flatId = need(state.flatAId, "flat A");
    const karimId = need(state.karimId, "Karim");
    const body = tenantBody(state, {
      flatId,
      mainTenancyId: karimId,
      receiptNameOn: "MAIN_TENANT",
      nameEn: "TEST Sublet Hasan",
      gender: "MALE",
      phone: "01600000004",
      rentAmount: 3000,
      meterType: "POSTPAID",
      hasWifi: false,
      hasWaste: false,
    });
    const response = await api.post<Tenancy>("/api/v1/tenancies", body);
    expectOk(response, "Adding the sublet tenant");
    state.subletId = response.body.id;

    const karim = await api.get<Tenancy>(`/api/v1/tenancies/${karimId}`);
    expectOk(karim, "Reading Karim");
    check(karim.body.subTenancies.some((sublet) => sublet.id === state.subletId), "Karim does not list the sublet");
  });

  await testNidUpload(state);
}

async function testNidUpload(state: TestState) {
  const api = state.superAdmin;

  await step("Upload Karim's NID front photo", async () => {
    const karimId = need(state.karimId, "Karim");
    const file = { bytes: await testPhoto(), fileName: "test-nid-front.png", contentType: "image/png" };
    expectOk(await api.upload(`/api/v1/tenancies/${karimId}/documents/NID_FRONT`, file), "Uploading the NID");
  });

  await step("The NID photo is really in Cloudflare R2", async () => {
    const karimId = need(state.karimId, "Karim");
    const link = await api.get<{ url: string }>(`/api/v1/tenancies/${karimId}/documents/NID_FRONT/view`);
    expectOk(link, "Getting the view link");
    const file = await api.download(link.body.url);
    check(file.status === 200, `Opening the stored photo gave HTTP ${file.status}`);
    check(file.contentType.startsWith("image/jpeg"), `The stored photo should be a JPG, got ${file.contentType}`);
  });

  await step("A file that is not a photo is refused as NID", async () => {
    const karimId = need(state.karimId, "Karim");
    const file = { bytes: Buffer.from("not a photo"), fileName: "notes.txt", contentType: "text/plain" };
    expectStatus(await api.upload(`/api/v1/tenancies/${karimId}/documents/NID_BACK`, file), 400, "Uploading a text file");
  });
}

// The first floor number that is free. When every allowed floor is taken, the floor limit is raised by one
// (the "Reset database" workflow puts the limit back to 5).
export async function findFreeFloorNumber(state: TestState): Promise<number> {
  const building = await state.superAdmin.get<Building>("/api/v1/building");
  expectOk(building, "Reading the building");
  const taken = new Set(building.body.floors.map((floor) => floor.number));
  for (let number = 1; number <= building.body.maxFloors; number++) {
    if (!taken.has(number)) return number;
  }
  const newLimit = Math.max(building.body.maxFloors, ...taken) + 1;
  expectOk(await state.superAdmin.patch("/api/v1/building/settings", { maxFloors: newLimit }), "Raising the floor limit");
  return newLimit;
}

