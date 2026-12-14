import { Router } from "express";
import { adminsRouter } from "../modules/admins/admins.route";
import { advancesRouter } from "../modules/advances/advances.route";
import { authRouter } from "../modules/auth/auth.route";
import { buildingRouter } from "../modules/building/building.route";
import { documentsRouter } from "../modules/documents/documents.route";
import { healthRouter } from "../modules/health/health.route";
import { receiptsRouter } from "../modules/receipts/receipts.route";
import { remindersRouter } from "../modules/reminders/reminders.route";
import { reportsRouter } from "../modules/reports/reports.route";
import { rentChargesRouter } from "../modules/rent-charges/rent-charges.route";
import { rentPaymentsRouter } from "../modules/rent-payments/rent-payments.route";
import { tenanciesRouter } from "../modules/tenancies/tenancies.route";
import { hooksRouter, telegramRouter } from "../modules/telegram/telegram.route";
import { tenantMessagesRouter } from "../modules/tenant-messages/tenant-messages.route";
import { utilityBillsRouter } from "../modules/utility-bills/utility-bills.route";

type ModuleRoute = {
  path: string;
  router: Router;
};

// Every feature module is listed here. A new module adds one line.
const moduleRoutes: ModuleRoute[] = [
  { path: "/health", router: healthRouter },
  { path: "/auth", router: authRouter },
  { path: "/admins", router: adminsRouter },
  { path: "/building", router: buildingRouter },
  // Listed before /tenancies so these longer paths are matched first
  { path: "/tenancies/:tenancyId/documents", router: documentsRouter },
  { path: "/tenancies/:tenancyId/advance", router: advancesRouter },
  { path: "/tenancies", router: tenanciesRouter },
  { path: "/rent-charges", router: rentChargesRouter },
  { path: "/rent-payments", router: rentPaymentsRouter },
  { path: "/utility-bills", router: utilityBillsRouter },
  { path: "/reports", router: reportsRouter },
  { path: "/messages", router: tenantMessagesRouter },
  { path: "/reminders", router: remindersRouter },
  { path: "/telegram", router: telegramRouter },
  // Public: opened from the link sent to the tenant, no login
  { path: "/receipts", router: receiptsRouter },
];

export const apiRouter = Router();

moduleRoutes.forEach((moduleRoute) => {
  apiRouter.use(moduleRoute.path, moduleRoute.router);
});

// Called by machines (Telegram, the hourly GitHub Action, the WhatsApp buttons), each with its own secret.
// Mounted in app.ts before the trusted-origin check, because machines send no Origin header.
export const machineRouter = Router();

machineRouter.use("/hooks", hooksRouter);
