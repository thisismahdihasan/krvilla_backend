import { z } from "zod";
import { ApiClient, describe } from "./api-client";
import { disableTestAdmin, testLogin } from "./area-1-login";
import { testFlatsAndTenants } from "./area-2-flats-tenants";
import { testCharges } from "./area-3-charges";
import { testMonthlyMessages } from "./area-4-messages";
import { testPayments } from "./area-5-payments";
import { testElectricity } from "./area-6-electricity";
import { testAdvanceAndMoveOut } from "./area-7-advance";
import { testSafeDeletes } from "./area-8-safe-deletes";
import { readReportBefore, testIncomeReport } from "./area-9-income-report";
import { testTelegram } from "./area-10-telegram";
import { printSummary, startArea } from "./scoreboard";
import { newTestState, TEST_NAME_PREFIX } from "./test-state";

// Run by the "Full test" GitHub workflow. It uses the live API like a person would,
// checks every main feature, and prints one PASS or FAIL line per step.
// It makes test data (all names start with "TEST"), so run "Reset database" afterwards.
//
// The repository is public, so this script never prints a password, a login cookie,
// a receipt link or a phone number. Only step names and short API error lines.

const inputSchema = z.object({
  API_URL: z.url(),
  SUPER_ADMIN_EMAIL: z.email().trim().toLowerCase(),
  SUPER_ADMIN_PASSWORD: z.string().min(1),
});

// Render's free server sleeps. Ask the health page for up to 3 minutes before giving up.
const WAKE_UP_TRIES = 18;
const WAKE_UP_PAUSE_MS = 10_000;

type Tenancy = { nameEn: string };

async function waitForServer(apiUrl: string): Promise<boolean> {
  for (let attempt = 1; attempt <= WAKE_UP_TRIES; attempt++) {
    try {
      const response = await fetch(`${apiUrl}/api/v1/health`, { signal: AbortSignal.timeout(60_000) });
      if (response.ok) return true;
      console.log(`Server not ready yet (HTTP ${response.status}), try ${attempt} of ${WAKE_UP_TRIES}`);
    } catch {
      console.log(`Server not answering yet, try ${attempt} of ${WAKE_UP_TRIES}`);
    }
    await new Promise((resolve) => setTimeout(resolve, WAKE_UP_PAUSE_MS));
  }
  return false;
}

// The test adds and pays for test tenants. That is fine on an empty or test-only database,
// but it would mix fake money into real reports, so stop if any real tenant is there.
async function findRealTenants(superAdmin: ApiClient): Promise<number | null> {
  const response = await superAdmin.get<Tenancy[]>("/api/v1/tenancies");
  if (response.status !== 200) return null;
  return response.body.filter((tenancy) => !tenancy.nameEn.startsWith(TEST_NAME_PREFIX)).length;
}

async function main() {
  const parsed = inputSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("The secrets are missing or wrong (API_URL, SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD).");
    process.exit(1);
  }
  const input = parsed.data;
  const apiUrl = input.API_URL.replace(/\/+$/, "");

  startArea("0. Before the test");
  if (!(await waitForServer(apiUrl))) {
    console.error("❌ The server did not wake up in 3 minutes. Nothing was tested.");
    process.exit(1);
  }
  console.log("✅ PASS  Server is awake");

  const superAdmin = new ApiClient(apiUrl);
  const login = await superAdmin.login(input.SUPER_ADMIN_EMAIL, input.SUPER_ADMIN_PASSWORD);
  if (login.status !== 200) {
    console.error(`❌ Super admin login failed (${describe(login)}). Check the SUPER_ADMIN secrets.`);
    process.exit(1);
  }
  console.log("✅ PASS  Super admin logged in");

  const realTenants = await findRealTenants(superAdmin);
  if (realTenants === null) {
    console.error("❌ Could not read the tenant list. Nothing was tested.");
    process.exit(1);
  }
  if (realTenants > 0) {
    console.error(`❌ Found ${realTenants} real tenant(s) (names not starting with "TEST").`);
    console.error("The test adds fake payments, so it only runs on an empty or test-only database. Nothing was changed.");
    process.exit(1);
  }
  console.log("✅ PASS  No real tenants, safe to add test data");

  const state = newTestState(superAdmin);
  await readReportBefore(state);

  await testLogin(state, apiUrl, input.SUPER_ADMIN_EMAIL, input.SUPER_ADMIN_PASSWORD);
  await testFlatsAndTenants(state);
  await testCharges(state);
  await testMonthlyMessages(state);
  await testPayments(state);
  await testElectricity(state);
  await testAdvanceAndMoveOut(state);
  await testSafeDeletes(state);
  await testIncomeReport(state);
  // Last, so the Telegram message shows everything the test made
  await testTelegram(state);
  await disableTestAdmin(state, apiUrl);

  const allPassed = printSummary();
  console.log("");
  console.log('Next: run the "Reset database" workflow to remove the test data.');
  process.exit(allPassed ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error("❌ The test stopped unexpectedly:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
