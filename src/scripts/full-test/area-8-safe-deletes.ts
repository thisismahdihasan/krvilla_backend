import { expectOk, expectStatus } from "./api-client";
import { findFreeFloorNumber } from "./area-2-flats-tenants";
import { check, need, startArea, step } from "./scoreboard";
import { testPhoto } from "./test-files";
import type { TestState } from "./test-state";

// 8. Safe deletes: only something added by mistake, with no money linked, can be deleted.
// Money records themselves are never deleted.
export async function testSafeDeletes(state: TestState) {
  startArea("8. Safe deletes");
  const api = state.superAdmin;

  await step("A tenant with money linked cannot be deleted", async () => {
    const karimId = need(state.karimId, "Karim");
    expectStatus(await api.delete(`/api/v1/tenancies/${karimId}`), 409, "Deleting Karim");
  });

  await step("A payment has no delete at all", async () => {
    const paymentId = need(state.bkashPaymentId, "the bKash payment");
    expectStatus(await api.delete(`/api/v1/rent-payments/${paymentId}`), 404, "Deleting a payment");
  });

  let wrongEntryId: string | null = null;
  await step("Add a sublet tenant by mistake (no money)", async () => {
    const flatId = need(state.flatAId, "flat A");
    const karimId = need(state.karimId, "Karim");
    const response = await api.post<{ id: string }>("/api/v1/tenancies", {
      flatId,
      mainTenancyId: karimId,
      nameEn: "TEST Wrong Entry",
      phone: "01500000005",
      rentAmount: 2000,
      meterType: "POSTPAID",
      hasWifi: false,
      hasWaste: false,
      moveInDate: state.today,
    });
    expectOk(response, "Adding the tenant");
    wrongEntryId = response.body.id;
  });

  await step("The test admin cannot delete a tenant (super admin only)", async () => {
    const admin = need(state.admin, "the admin login");
    const tenancyId = need(wrongEntryId, "the wrong entry");
    expectStatus(await admin.delete(`/api/v1/tenancies/${tenancyId}`), 403, "Admin deleting a tenant");
  });

  await step("Super admin deletes the tenant added by mistake", async () => {
    const tenancyId = need(wrongEntryId, "the wrong entry");
    expectOk(await api.delete(`/api/v1/tenancies/${tenancyId}`), "Deleting the tenant");
    expectStatus(await api.get(`/api/v1/tenancies/${tenancyId}`), 404, "Reading the deleted tenant");
  });

  await step("Upload a photo and delete it again", async () => {
    const karimId = need(state.karimId, "Karim");
    const file = { bytes: await testPhoto(), fileName: "test-photo.png", contentType: "image/png" };
    expectOk(await api.upload(`/api/v1/tenancies/${karimId}/documents/PHOTO`, file), "Uploading the photo");
    expectOk(await api.delete(`/api/v1/tenancies/${karimId}/documents/PHOTO`), "Deleting the photo");
    const list = await api.get<{ type: string }[]>(`/api/v1/tenancies/${karimId}/documents`);
    expectOk(list, "Listing documents");
    check(!list.body.some((document) => document.type === "PHOTO"), "The photo is still listed");
    check(list.body.some((document) => document.type === "NID_FRONT"), "The NID photo should still be there");
  });

  await step("A floor with tenants cannot be deleted", async () => {
    const floorId = need(state.floorId, "the test floor");
    expectStatus(await api.delete(`/api/v1/building/floors/${floorId}`), 409, "Deleting the test floor");
  });

  await step("An empty floor can be deleted", async () => {
    const number = await findFreeFloorNumber(state);
    const floor = await api.post<{ id: string }>("/api/v1/building/floors", { number });
    expectOk(floor, "Adding an empty floor");
    expectOk(await api.delete(`/api/v1/building/floors/${floor.body.id}`), "Deleting the empty floor");
  });
}
