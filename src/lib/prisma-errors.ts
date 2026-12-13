// Prisma error code P2002 means the database refused a row because a unique rule was broken
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
