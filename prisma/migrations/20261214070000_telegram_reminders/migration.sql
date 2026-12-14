-- CreateEnum
CREATE TYPE "TenantMessageKind" AS ENUM ('RENT_FIRST', 'RENT_REMINDER', 'RENT_OVERDUE', 'ELECTRICITY_NEW', 'ELECTRICITY_REMINDER');

-- AlterTable
ALTER TABLE "UtilityBill" ADD COLUMN "palliBidyutLastDate" DATE,
ADD COLUMN "paidToPalliBidyutOn" DATE;

-- CreateTable
CREATE TABLE "ReminderSetting" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "digestHour" INTEGER NOT NULL DEFAULT 9,
    "snoozeOptions" JSONB NOT NULL DEFAULT '[{"kind":"AFTER_HOURS","hours":1},{"kind":"AT_HOUR","hour":16}]',
    "rentFirstDay" INTEGER NOT NULL DEFAULT 1,
    "rentReminderDay" INTEGER NOT NULL DEFAULT 8,
    "rentOverdueDay" INTEGER NOT NULL DEFAULT 13,
    "rentPhoneDay" INTEGER NOT NULL DEFAULT 15,
    "electricityTenantDaysBefore" INTEGER NOT NULL DEFAULT 2,
    "electricityReminderDaysBefore" INTEGER NOT NULL DEFAULT 2,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReminderSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BotState" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "digestSentOn" DATE,
    "snoozedUntil" TIMESTAMP(3),
    "electricityHiddenOn" DATE,
    "summarySentForMonth" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantMessageSend" (
    "id" TEXT NOT NULL,
    "tenancyId" TEXT NOT NULL,
    "kind" "TenantMessageKind" NOT NULL,
    "month" DATE NOT NULL,
    "sentOn" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantMessageSend_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TenantMessageSend_tenancyId_idx" ON "TenantMessageSend"("tenancyId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantMessageSend_tenancyId_kind_month_key" ON "TenantMessageSend"("tenancyId", "kind", "month");

-- AddForeignKey
ALTER TABLE "TenantMessageSend" ADD CONSTRAINT "TenantMessageSend_tenancyId_fkey" FOREIGN KEY ("tenancyId") REFERENCES "Tenancy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Written by hand from here: Prisma cannot model CHECK constraints.

-- The settings and the bot's memory are one row each, always with the id 'main'
ALTER TABLE "ReminderSetting" ADD CONSTRAINT "ReminderSetting_single_row" CHECK ("id" = 'main');
ALTER TABLE "BotState" ADD CONSTRAINT "BotState_single_row" CHECK ("id" = 'main');

-- Only an electricity bill has Palli Bidyut's last day and the day we paid Palli Bidyut
ALTER TABLE "UtilityBill" ADD CONSTRAINT "UtilityBill_palli_bidyut_only_electricity" CHECK (
  "type"::text = 'ELECTRICITY' OR ("palliBidyutLastDate" IS NULL AND "paidToPalliBidyutOn" IS NULL)
);
