-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');

-- AlterTable
ALTER TABLE "Tenancy" ADD COLUMN     "gender" "Gender",
ADD COLUMN     "language" "ReceiptLanguage" NOT NULL DEFAULT 'BN';
