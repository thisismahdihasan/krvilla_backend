-- Written by hand. Prisma cannot describe CHECK rules in the schema.
-- They make the database refuse impossible values even if the code has a bug.

-- Money must be positive (a payment or an advance of zero taka makes no sense)
ALTER TABLE "RentPayment" ADD CONSTRAINT "RentPayment_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_rentAmount_positive" CHECK ("rentAmount" > 0);

-- Money that can be zero but never negative
ALTER TABLE "RentCharge" ADD CONSTRAINT "RentCharge_amountDue_not_negative" CHECK ("amountDue" >= 0);
ALTER TABLE "UtilityBill" ADD CONSTRAINT "UtilityBill_amount_not_negative" CHECK ("amount" >= 0);
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_wifiFee_not_negative" CHECK ("wifiFee" IS NULL OR "wifiFee" >= 0);
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_wasteFee_not_negative" CHECK ("wasteFee" IS NULL OR "wasteFee" >= 0);

-- A tenancy cannot be its own main tenant, and nobody moves out before moving in
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_not_own_main_tenancy" CHECK ("mainTenancyId" IS NULL OR "mainTenancyId" <> "id");
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_moveOut_after_moveIn" CHECK ("moveOutDate" IS NULL OR "moveOutDate" >= "moveInDate");

-- Building rules: floor 0 is the ground floor, and the building has at least one floor
ALTER TABLE "Floor" ADD CONSTRAINT "Floor_number_not_negative" CHECK ("number" >= 0);
ALTER TABLE "BuildingSetting" ADD CONSTRAINT "BuildingSetting_maxFloors_positive" CHECK ("maxFloors" > 0);

-- Reminder slots start at 1
ALTER TABLE "ReminderLog" ADD CONSTRAINT "ReminderLog_slot_positive" CHECK ("slot" >= 1);
