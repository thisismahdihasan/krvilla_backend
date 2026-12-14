import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";
import { registerAdminsDocs } from "../admins/admins.docs";
import { registerAdvancesDocs } from "../advances/advances.docs";
import { registerAuthDocs } from "../auth/auth.docs";
import { registerBuildingDocs } from "../building/building.docs";
import { registerDocumentsDocs } from "../documents/documents.docs";
import { registerHealthDocs } from "../health/health.docs";
import { registerReceiptsDocs } from "../receipts/receipts.docs";
import { registerRemindersDocs } from "../reminders/reminders.docs";
import { registerReportsDocs } from "../reports/reports.docs";
import { registerRentChargesDocs } from "../rent-charges/rent-charges.docs";
import { registerRentPaymentsDocs } from "../rent-payments/rent-payments.docs";
import { registerTelegramDocs } from "../telegram/telegram.docs";
import { registerTenanciesDocs } from "../tenancies/tenancies.docs";
import { registerTenantMessagesDocs } from "../tenant-messages/tenant-messages.docs";
import { registerUtilityBillsDocs } from "../utility-bills/utility-bills.docs";
import { registerCommonDocs } from "./docs.common";

export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry();

  // Every module with endpoints adds one line here
  registerCommonDocs(registry);
  registerHealthDocs(registry);
  registerAuthDocs(registry);
  registerAdminsDocs(registry);
  registerBuildingDocs(registry);
  registerTenanciesDocs(registry);
  registerDocumentsDocs(registry);
  registerRentChargesDocs(registry);
  registerAdvancesDocs(registry);
  registerRentPaymentsDocs(registry);
  registerUtilityBillsDocs(registry);
  registerReceiptsDocs(registry);
  registerReportsDocs(registry);
  registerTenantMessagesDocs(registry);
  registerRemindersDocs(registry);
  registerTelegramDocs(registry);

  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: "3.1.0",
    info: { title: "KR Villa API", version: "0.1.0" },
  });
}
