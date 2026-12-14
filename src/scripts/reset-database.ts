import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";
import { PrismaClient } from "../generated/prisma/client";
import { createFileStorage, createR2Client } from "../lib/file-storage";
import { DOCUMENTS_FOLDER } from "../modules/documents/documents.rules";

// Run by the "Reset database" GitHub workflow, by hand only. It wipes the test data:
// floors, flats, tenants (sublets too), rent, payments, bills, documents, logs and every admin
// except the SUPER_ADMIN, and deletes the tenant files from Cloudflare R2.
// It keeps the SUPER_ADMIN, so they can log straight back in, and it keeps the tables.
// Never run it once real tenants are in the system: every record would be lost.
const inputSchema = z.object({
  // A second lock: the script refuses unless RESET was typed, even if run some other way
  RESET_CONFIRMATION: z.literal("RESET", { error: "Type RESET to run the reset" }),
  DATABASE_URL: z.url(),
  // Cloudflare shows the address with the bucket name at the end; only the part before it is kept
  R2_ENDPOINT: z.url().transform((address) => new URL(address).origin),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().min(1),
});

type Input = z.infer<typeof inputSchema>;
type Deleted = { what: string; count: number };

async function main() {
  const parsed = inputSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Nothing was changed. The confirmation or the secrets are missing or wrong:");
    console.error(z.prettifyError(parsed.error));
    process.exit(1);
  }
  const input = parsed.data;

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: input.DATABASE_URL }) });
  try {
    const deleted = await wipeDatabase(prisma);
    for (const row of deleted) {
      console.log(`Deleted ${row.count} ${row.what}`);
    }
    const kept = await prisma.user.count({ where: { role: "SUPER_ADMIN" } });
    console.log(`Kept ${kept} super admin`);
    if (kept === 0) {
      console.log('There is no super admin. Run the "Create super admin" workflow before logging in.');
    }
  } finally {
    await prisma.$disconnect();
  }

  // After the database, so no row ever points to a file that is already gone
  const fileCount = await deleteTenantFiles(input);
  console.log(`Deleted ${fileCount} tenant files from storage`);
}

// Children before parents, so no foreign key stops a delete.
// One transaction: if any step fails, nothing is deleted at all.
function wipeDatabase(prisma: PrismaClient) {
  return prisma.$transaction(
    async (tx) => {
      const deleted: Deleted[] = [];
      const remove = async (what: string, run: Promise<{ count: number }>) => {
        deleted.push({ what, count: (await run).count });
      };

      await remove("rent payments", tx.rentPayment.deleteMany());
      await remove("rent charges", tx.rentCharge.deleteMany());
      await remove("utility bill payments", tx.utilityBillPayment.deleteMany());
      await remove("utility bills", tx.utilityBill.deleteMany());
      await remove("advances", tx.advance.deleteMany());
      await remove("reminder logs", tx.reminderLog.deleteMany());
      await remove("tenant message send marks", tx.tenantMessageSend.deleteMany());
      await remove("documents", tx.document.deleteMany());
      // Sublet tenants point to their main tenant, so they go first
      await remove("sublet tenants", tx.tenancy.deleteMany({ where: { mainTenancyId: { not: null } } }));
      await remove("main tenants", tx.tenancy.deleteMany());
      await remove("flats", tx.flat.deleteMany());
      await remove("floors", tx.floor.deleteMany());
      await remove("building settings (the floor limit goes back to 5)", tx.buildingSetting.deleteMany());
      await remove("reminder settings (back to the defaults)", tx.reminderSetting.deleteMany());
      await remove("Telegram bot state", tx.botState.deleteMany());
      await remove("audit log rows", tx.auditLog.deleteMany());
      await remove("users other than the super admin", tx.user.deleteMany({ where: { role: { not: "SUPER_ADMIN" } } }));
      return deleted;
    },
    // The database is far away, so give the whole wipe up to a minute
    { maxWait: 10_000, timeout: 60_000 },
  );
}

// Only files under the tenant folder, so nothing else in the bucket is ever touched
async function deleteTenantFiles(input: Input) {
  const client = createR2Client({
    endpoint: input.R2_ENDPOINT,
    accessKeyId: input.R2_ACCESS_KEY_ID,
    secretAccessKey: input.R2_SECRET_ACCESS_KEY,
  });
  const storage = createFileStorage(client, input.R2_BUCKET);
  const keys = await storage.listFileKeys(DOCUMENTS_FOLDER);
  for (const key of keys) {
    await storage.deleteFile(key);
  }
  return keys.length;
}

main().catch((error: unknown) => {
  // Only the message is printed, so the secrets cannot leak into the log
  console.error("The reset failed:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
