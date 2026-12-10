-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'TENANT');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "FlatSide" AS ENUM ('A', 'B');

-- CreateEnum
CREATE TYPE "TenancyStatus" AS ENUM ('ACTIVE', 'LEFT');

-- CreateEnum
CREATE TYPE "MeterType" AS ENUM ('PREPAID', 'POSTPAID');

-- CreateEnum
CREATE TYPE "ReceiptNameOn" AS ENUM ('TENANT', 'MAIN_TENANT');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('NID_FRONT', 'NID_BACK', 'PHOTO', 'AGREEMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "AdvanceStatus" AS ENUM ('HELD', 'ADJUSTED', 'FORFEITED');

-- CreateEnum
CREATE TYPE "PaymentSource" AS ENUM ('CASH', 'BKASH', 'NAGAD', 'ADVANCE_ADJUSTMENT');

-- CreateEnum
CREATE TYPE "ReceiptLanguage" AS ENUM ('BN', 'EN');

-- CreateEnum
CREATE TYPE "UtilityType" AS ENUM ('ELECTRICITY', 'WIFI', 'WASTE');

-- CreateEnum
CREATE TYPE "ReminderType" AS ENUM ('TO_LET_SIGN');

-- CreateEnum
CREATE TYPE "AuditEntity" AS ENUM ('USER', 'TENANCY', 'ADVANCE', 'RENT_CHARGE', 'RENT_PAYMENT', 'UTILITY_BILL');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATED', 'UPDATED', 'RENT_AMOUNT_CHANGED', 'ADVANCE_ADJUSTED', 'ADVANCE_FORFEITED', 'USER_APPROVED', 'USER_REJECTED');

-- CreateTable
CREATE TABLE "Advance" (
    "id" TEXT NOT NULL,
    "tenancyId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "AdvanceStatus" NOT NULL DEFAULT 'HELD',
    "receivedOn" DATE NOT NULL,
    "settledOn" DATE,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Advance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "entity" "AuditEntity" NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuildingSetting" (
    "id" TEXT NOT NULL,
    "maxFloors" INTEGER NOT NULL DEFAULT 5,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuildingSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Floor" (
    "id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Floor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Flat" (
    "id" TEXT NOT NULL,
    "floorId" TEXT NOT NULL,
    "side" "FlatSide" NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Flat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "tenancyId" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReminderLog" (
    "id" TEXT NOT NULL,
    "tenancyId" TEXT NOT NULL,
    "type" "ReminderType" NOT NULL,
    "sentOn" DATE NOT NULL,
    "slot" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReminderLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentCharge" (
    "id" TEXT NOT NULL,
    "tenancyId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "amountDue" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RentCharge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentPayment" (
    "id" TEXT NOT NULL,
    "rentChargeId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "source" "PaymentSource" NOT NULL,
    "paidOn" DATE NOT NULL,
    "transactionRef" TEXT,
    "receiptToken" TEXT NOT NULL,
    "receiptLanguage" "ReceiptLanguage" NOT NULL DEFAULT 'BN',
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RentPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenancy" (
    "id" TEXT NOT NULL,
    "flatId" TEXT NOT NULL,
    "status" "TenancyStatus" NOT NULL DEFAULT 'ACTIVE',
    "userId" TEXT,
    "mainTenancyId" TEXT,
    "receiptNameOn" "ReceiptNameOn" NOT NULL DEFAULT 'TENANT',
    "nameEn" TEXT NOT NULL,
    "nameBn" TEXT,
    "phone" TEXT NOT NULL,
    "rentAmount" INTEGER NOT NULL,
    "meterType" "MeterType" NOT NULL DEFAULT 'PREPAID',
    "meterNumber" TEXT,
    "hasWifi" BOOLEAN NOT NULL DEFAULT false,
    "wifiFee" INTEGER,
    "hasWaste" BOOLEAN NOT NULL DEFAULT true,
    "wasteFee" INTEGER,
    "moveInDate" DATE NOT NULL,
    "moveOutDate" DATE,
    "toLetPosted" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenancy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UtilityBill" (
    "id" TEXT NOT NULL,
    "tenancyId" TEXT NOT NULL,
    "type" "UtilityType" NOT NULL,
    "month" DATE NOT NULL,
    "amount" INTEGER NOT NULL,
    "isPaid" BOOLEAN NOT NULL DEFAULT false,
    "paidOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UtilityBill_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Advance_tenancyId_key" ON "Advance"("tenancyId");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_idx" ON "AuditLog"("actorId");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE UNIQUE INDEX "Floor_number_key" ON "Floor"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Flat_code_key" ON "Flat"("code");

-- CreateIndex
CREATE INDEX "Flat_floorId_idx" ON "Flat"("floorId");

-- CreateIndex
CREATE UNIQUE INDEX "Flat_floorId_side_key" ON "Flat"("floorId", "side");

-- CreateIndex
CREATE UNIQUE INDEX "Document_storageKey_key" ON "Document"("storageKey");

-- CreateIndex
CREATE INDEX "Document_tenancyId_idx" ON "Document"("tenancyId");

-- CreateIndex
CREATE INDEX "ReminderLog_tenancyId_idx" ON "ReminderLog"("tenancyId");

-- CreateIndex
CREATE UNIQUE INDEX "ReminderLog_tenancyId_type_sentOn_slot_key" ON "ReminderLog"("tenancyId", "type", "sentOn", "slot");

-- CreateIndex
CREATE INDEX "RentCharge_tenancyId_idx" ON "RentCharge"("tenancyId");

-- CreateIndex
CREATE INDEX "RentCharge_month_idx" ON "RentCharge"("month");

-- CreateIndex
CREATE UNIQUE INDEX "RentCharge_tenancyId_month_key" ON "RentCharge"("tenancyId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "RentPayment_receiptToken_key" ON "RentPayment"("receiptToken");

-- CreateIndex
CREATE INDEX "RentPayment_rentChargeId_idx" ON "RentPayment"("rentChargeId");

-- CreateIndex
CREATE INDEX "RentPayment_transactionRef_idx" ON "RentPayment"("transactionRef");

-- CreateIndex
CREATE INDEX "RentPayment_recordedById_idx" ON "RentPayment"("recordedById");

-- CreateIndex
CREATE UNIQUE INDEX "RentPayment_rentChargeId_transactionRef_key" ON "RentPayment"("rentChargeId", "transactionRef");

-- CreateIndex
CREATE UNIQUE INDEX "Tenancy_userId_key" ON "Tenancy"("userId");

-- CreateIndex
CREATE INDEX "Tenancy_flatId_idx" ON "Tenancy"("flatId");

-- CreateIndex
CREATE INDEX "Tenancy_mainTenancyId_idx" ON "Tenancy"("mainTenancyId");

-- CreateIndex
CREATE INDEX "Tenancy_status_idx" ON "Tenancy"("status");

-- CreateIndex
CREATE INDEX "Tenancy_phone_idx" ON "Tenancy"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_status_idx" ON "User"("role", "status");

-- CreateIndex
CREATE INDEX "UtilityBill_tenancyId_idx" ON "UtilityBill"("tenancyId");

-- CreateIndex
CREATE UNIQUE INDEX "UtilityBill_tenancyId_type_month_key" ON "UtilityBill"("tenancyId", "type", "month");

-- AddForeignKey
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_tenancyId_fkey" FOREIGN KEY ("tenancyId") REFERENCES "Tenancy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Flat" ADD CONSTRAINT "Flat_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "Floor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_tenancyId_fkey" FOREIGN KEY ("tenancyId") REFERENCES "Tenancy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderLog" ADD CONSTRAINT "ReminderLog_tenancyId_fkey" FOREIGN KEY ("tenancyId") REFERENCES "Tenancy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentCharge" ADD CONSTRAINT "RentCharge_tenancyId_fkey" FOREIGN KEY ("tenancyId") REFERENCES "Tenancy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentPayment" ADD CONSTRAINT "RentPayment_rentChargeId_fkey" FOREIGN KEY ("rentChargeId") REFERENCES "RentCharge"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentPayment" ADD CONSTRAINT "RentPayment_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_flatId_fkey" FOREIGN KEY ("flatId") REFERENCES "Flat"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tenancy" ADD CONSTRAINT "Tenancy_mainTenancyId_fkey" FOREIGN KEY ("mainTenancyId") REFERENCES "Tenancy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UtilityBill" ADD CONSTRAINT "UtilityBill_tenancyId_fkey" FOREIGN KEY ("tenancyId") REFERENCES "Tenancy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
