import { randomBytes } from "node:crypto";
import { ApiClient, expectOk, expectStatus } from "./api-client";
import { check, need, startArea, step } from "./scoreboard";
import type { TestState } from "./test-state";

type Admin = { id: string; status: string; mustChangePassword: boolean };

// 1. Login: wrong password, super admin, and a new ADMIN made for this test
export async function testLogin(state: TestState, apiUrl: string, superAdminEmail: string, superAdminPassword: string) {
  startArea("1. Login");

  await step("Wrong password is refused", async () => {
    const stranger = new ApiClient(apiUrl);
    const response = await stranger.login(superAdminEmail, `${superAdminPassword}-wrong`);
    expectStatus(response, 401, "Login with a wrong password");
  });

  await step("Nobody can read tenants without logging in", async () => {
    const stranger = new ApiClient(apiUrl);
    expectStatus(await stranger.get("/api/v1/tenancies"), 401, "Reading tenants without login");
  });

  // The super admin already logged in before this area (the test cannot start without it), so only check who it is
  await step("Super admin is logged in", async () => {
    const response = await state.superAdmin.get<{ role: string }>("/api/v1/auth/me");
    expectOk(response, "Reading the logged-in user");
    check(response.body.role === "SUPER_ADMIN", `Expected role SUPER_ADMIN, got ${response.body.role}`);
  });

  // An admin added by the super admin can log in straight away, but must choose their own password first
  await step("Super admin adds a test admin", async () => {
    const response = await state.superAdmin.post<Admin>("/api/v1/admins", {
      name: "TEST Admin",
      email: state.adminEmail,
      password: state.adminPassword,
    });
    expectOk(response, "Adding an admin");
    check(response.body.status === "APPROVED", `A new admin should be APPROVED, got ${response.body.status}`);
    check(response.body.mustChangePassword, "A new admin should have to change the password");
    state.adminId = response.body.id;
  });

  await step("Admin logs in", async () => {
    need(state.adminId, "the test admin");
    const admin = new ApiClient(apiUrl);
    const response = await admin.login(state.adminEmail, state.adminPassword);
    expectOk(response, "Admin login");
    check(response.body.role === "ADMIN", `Expected role ADMIN, got ${response.body.role}`);
    state.admin = admin;
  });

  await step("Admin must change the password before anything else", async () => {
    const admin = need(state.admin, "the admin login");
    expectStatus(await admin.get("/api/v1/tenancies"), 403, "Admin reading tenants before changing the password");
  });

  // The owner gets one Telegram note for this change ("TEST Admin changed their password")
  await step("Admin changes the password", async () => {
    const admin = need(state.admin, "the admin login");
    const newPassword = randomBytes(24).toString("base64url");
    const response = await admin.post<{ mustChangePassword: boolean }>("/api/v1/auth/change-password", {
      currentPassword: state.adminPassword,
      newPassword,
    });
    expectOk(response, "Changing the password");
    state.adminPassword = newPassword;
    check(!response.body.mustChangePassword, "After the change, mustChangePassword should be false");
    expectOk(await admin.get("/api/v1/tenancies"), "Admin reading tenants after changing the password");
  });

  await step("Admin cannot manage admins (super admin only)", async () => {
    const admin = need(state.admin, "the admin login");
    expectStatus(await admin.get("/api/v1/admins"), 403, "Admin reading the admin list");
  });
}

// At the very end: the test admin is switched off, so it can never be used again
export async function disableTestAdmin(state: TestState, apiUrl: string) {
  startArea("Clean up");

  await step("Disable the test admin", async () => {
    const adminId = need(state.adminId, "the test admin");
    const response = await state.superAdmin.patch<Admin>(`/api/v1/admins/${adminId}/status`, { status: "DISABLED" });
    expectOk(response, "Disabling the admin");
  });

  await step("Disabled admin cannot log in", async () => {
    need(state.adminId, "the test admin");
    const admin = new ApiClient(apiUrl);
    expectStatus(await admin.login(state.adminEmail, state.adminPassword), 401, "Login of a disabled admin");
  });
}
