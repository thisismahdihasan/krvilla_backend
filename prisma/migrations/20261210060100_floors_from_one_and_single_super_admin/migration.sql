-- Written by hand: Prisma cannot model CHECK constraints or partial unique indexes.

-- There is no ground floor. Floors start at 1.
ALTER TABLE "Floor" DROP CONSTRAINT "Floor_number_not_negative";
ALTER TABLE "Floor" ADD CONSTRAINT "Floor_number_positive" CHECK ("number" >= 1);

-- Only one SUPER_ADMIN can ever exist. The database enforces this, not only the code.
CREATE UNIQUE INDEX "User_single_super_admin" ON "User" ("role") WHERE "role" = 'SUPER_ADMIN';
