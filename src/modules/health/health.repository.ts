import { prisma } from "../../lib/prisma";

// The smallest possible query. It only proves the database answers.
export async function pingDatabase(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}
