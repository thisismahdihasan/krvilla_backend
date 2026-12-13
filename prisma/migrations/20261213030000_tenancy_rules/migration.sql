-- Written by hand: Prisma cannot model CHECK constraints or partial unique indexes.

-- A flat can have only one ACTIVE main tenant. Sublet tenants (mainTenancyId set) are not counted.
CREATE UNIQUE INDEX "Tenancy_one_active_main_per_flat" ON "Tenancy" ("flatId")
  WHERE "status" = 'ACTIVE' AND "mainTenancyId" IS NULL;

-- A fee is set exactly when the tenant has that service
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_wifiFee_matches_hasWifi" CHECK ("hasWifi" = ("wifiFee" IS NOT NULL));
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_wasteFee_matches_hasWaste" CHECK ("hasWaste" = ("wasteFee" IS NOT NULL));
