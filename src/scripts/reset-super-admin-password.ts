import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";
import { PrismaClient } from "../generated/prisma/client";
import { hashPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../lib/password";

// Run by the "Reset super admin password" GitHub workflow, by hand only, when the super admin forgot
// their password. The new password is the SUPER_ADMIN_PASSWORD GitHub Secret, so no password is ever
// written in the code, in git or in a log. Every login of the super admin stops working.
const inputSchema = z.object({
  // A second lock: the script refuses unless PASSWORD was typed, even if run some other way
  RESET_CONFIRMATION: z.literal("PASSWORD", { error: "Type PASSWORD to run the reset" }),
  DATABASE_URL: z.url(),
  SUPER_ADMIN_PASSWORD: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
});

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
    const superAdmin = await prisma.user.findFirst({ where: { role: "SUPER_ADMIN" }, select: { id: true } });
    if (!superAdmin) {
      console.log('There is no super admin yet. Run the "Create super admin" workflow instead.');
      process.exit(1);
    }

    const passwordHash = await hashPassword(input.SUPER_ADMIN_PASSWORD);
    // The password, the higher tokenVersion (logs out every old login) and the audit row are saved together
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: superAdmin.id },
        data: { passwordHash, mustChangePassword: false, tokenVersion: { increment: 1 } },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: null,
          entity: "USER",
          entityId: superAdmin.id,
          action: "PASSWORD_RESET",
          details: { by: "Reset super admin password workflow" },
        },
        select: { id: true },
      });
    });
    console.log("The super admin password was reset. Log in with the password saved in the SUPER_ADMIN_PASSWORD secret.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Only the message is printed, so the secrets cannot leak into the log
  console.error("The reset failed:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
