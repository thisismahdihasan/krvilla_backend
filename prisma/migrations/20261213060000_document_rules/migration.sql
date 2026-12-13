-- AlterEnum
ALTER TYPE "AuditEntity" ADD VALUE 'DOCUMENT';

-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'REPLACED';
ALTER TYPE "AuditAction" ADD VALUE 'DELETED';
ALTER TYPE "AuditAction" ADD VALUE 'VIEWED';
ALTER TYPE "AuditAction" ADD VALUE 'DOWNLOADED';

-- Written by hand: Prisma cannot model partial unique indexes.
-- A tenancy keeps one file of each type (one NID front, one photo, ...). A new upload replaces the old one.
-- OTHER is left out so several extra files can be added later.
CREATE UNIQUE INDEX "Document_one_per_type" ON "Document" ("tenancyId", "type") WHERE "type" <> 'OTHER';
