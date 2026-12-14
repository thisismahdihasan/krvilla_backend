-- The rent days are now counted from one last day to pay (default the 8th), set by the super admin.
-- The four fixed days (1, 8, 13, 15) are replaced. Rent charges already made keep their own dueDate.
-- AlterTable
ALTER TABLE "ReminderSetting" DROP COLUMN "rentFirstDay",
DROP COLUMN "rentOverdueDay",
DROP COLUMN "rentPhoneDay",
DROP COLUMN "rentReminderDay",
ADD COLUMN     "rentLastDay" INTEGER NOT NULL DEFAULT 8,
ADD COLUMN     "rentOverdueDaysAfter" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "rentPhoneDaysAfter" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "rentReminderDaysBefore" INTEGER NOT NULL DEFAULT 2;
