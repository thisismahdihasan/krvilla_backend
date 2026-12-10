import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";
import { PrismaClient } from "../generated/prisma/client";
import { hashPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../lib/password";

// Run by the "Create super admin" GitHub workflow. The values come from GitHub Secrets,
// so no password is ever written in the code, in git or in a log.
const inputSchema = z.object({
  DATABASE_URL: z.url(),
  SUPER_ADMIN_EMAIL: z.email().trim().toLowerCase(),
  SUPER_ADMIN_NAME: z.string().trim().min(1),
  SUPER_ADMIN_PASSWORD: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
});

async function main() {
  const parsed = inputSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("The secrets are missing or wrong:");
    console.error(z.prettifyError(parsed.error));
    process.exit(1);
  }
  const input = parsed.data;

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: input.DATABASE_URL }) });

  try {
    const existing = await prisma.user.count({ where: { role: "SUPER_ADMIN" } });
    if (existing > 0) {
      console.log("A super admin already exists. Nothing was changed.");
      return;
    }

    await prisma.user.create({
      data: {
        email: input.SUPER_ADMIN_EMAIL,
        name: input.SUPER_ADMIN_NAME,
        passwordHash: await hashPassword(input.SUPER_ADMIN_PASSWORD),
        role: "SUPER_ADMIN",
        status: "APPROVED",
      },
      select: { id: true },
    });
    console.log("Super admin created.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Only the message is printed, so the secrets cannot leak into the log
  console.error("Could not create the super admin:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
