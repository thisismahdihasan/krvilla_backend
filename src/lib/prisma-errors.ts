// Prisma error code P2002 means the database refused a row because a unique rule was broken
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

// Prisma error code P2003 means the database refused because another row still points to this one,
// for example a payment that still points to the rent charge being deleted
export function isForeignKeyViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2003";
}
