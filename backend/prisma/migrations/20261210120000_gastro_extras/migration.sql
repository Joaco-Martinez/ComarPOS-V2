-- CreateEnum
CREATE TYPE "GastroRole" AS ENUM ('MOZO', 'CAJERO', 'ENCARGADO');

-- CreateEnum
CREATE TYPE "DiningPaymentStatus" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "DiningReservationStatus" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'SENTADA', 'CANCELADA', 'NO_VINO');

-- CreateEnum
CREATE TYPE "DiningOrderSource" AS ENUM ('SALON', 'QR', 'ONLINE', 'PEDIDOSYA', 'RAPPI', 'OTRA_APP');

-- CreateEnum
CREATE TYPE "DiningOnlineState" AS ENUM ('PENDIENTE_PAGO', 'PENDIENTE_CONFIRMACION', 'CONFIRMADO', 'RECHAZADO');

-- AlterTable
ALTER TABLE "DiningOrder" ADD COLUMN     "customerEmail" TEXT,
ADD COLUMN     "deliveryFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "externalRef" TEXT,
ADD COLUMN     "onlineState" "DiningOnlineState",
ADD COLUMN     "publicToken" TEXT,
ADD COLUMN     "scheduledFor" TIMESTAMP(3),
ADD COLUMN     "source" "DiningOrderSource" NOT NULL DEFAULT 'SALON';

-- AlterTable
ALTER TABLE "DiningOrderItem" ADD COLUMN     "basePrice" DOUBLE PRECISION,
ADD COLUMN     "priceRuleName" TEXT;

-- AlterTable
ALTER TABLE "MenuSite" ADD COLUMN     "deliveryEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "deliveryFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "deliveryMinOrder" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "deliveryZonesText" TEXT,
ADD COLUMN     "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "onlineEtaMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "onlineOrdersEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "onlinePayCash" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "onlinePayMp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reservationAutoConfirm" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reservationCapacity" INTEGER NOT NULL DEFAULT 40,
ADD COLUMN     "reservationHours" JSONB,
ADD COLUMN     "reservationMaxParty" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "reservationSlotMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "reservationsEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "tablePayEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "takeAwayEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "translations" JSONB;

-- AlterTable
ALTER TABLE "MenuSection" ADD COLUMN     "translations" JSONB;

-- AlterTable
ALTER TABLE "MenuSectionItem" ADD COLUMN     "translations" JSONB;

-- CreateTable
CREATE TABLE "GastroSettings" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "permissions" JSONB,
    "channelCommissions" JSONB,
    "comandaPrintMode" TEXT NOT NULL DEFAULT 'NAVEGADOR',
    "onboardingDone" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GastroSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GastroStaffProfile" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "userId" TEXT NOT NULL,
    "role" "GastroRole" NOT NULL DEFAULT 'MOZO',
    "pinHash" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GastroStaffProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuModifierGroup" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "name" TEXT NOT NULL,
    "minSelect" INTEGER NOT NULL DEFAULT 0,
    "maxSelect" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "translations" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuModifierGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuModifierOption" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "groupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "priceDelta" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "productId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "translations" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuModifierOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductModifierGroup" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "productId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductModifierGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiningPayment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "orderId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'MERCADOPAGO',
    "method" TEXT NOT NULL DEFAULT 'QR_MERCADOPAGO',
    "amount" DOUBLE PRECISION NOT NULL,
    "tipAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "DiningPaymentStatus" NOT NULL DEFAULT 'PENDIENTE',
    "preferenceId" TEXT,
    "externalId" TEXT,
    "payerName" TEXT,
    "appliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiningPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiningReservation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 90,
    "partySize" INTEGER NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT,
    "customerEmail" TEXT,
    "notes" TEXT,
    "tableId" TEXT,
    "status" "DiningReservationStatus" NOT NULL DEFAULT 'CONFIRMADA',
    "source" TEXT NOT NULL DEFAULT 'INTERNO',
    "publicToken" TEXT,
    "orderId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiningReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiningPriceRule" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "adjustPct" DOUBLE PRECISION NOT NULL,
    "channels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "fromTime" TEXT,
    "toTime" TEXT,
    "categoryIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "productIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiningPriceRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GastroSettings_tenantId_key" ON "GastroSettings"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "GastroStaffProfile_userId_key" ON "GastroStaffProfile"("userId");

-- CreateIndex
CREATE INDEX "GastroStaffProfile_tenantId_idx" ON "GastroStaffProfile"("tenantId");

-- CreateIndex
CREATE INDEX "MenuModifierGroup_tenantId_idx" ON "MenuModifierGroup"("tenantId");

-- CreateIndex
CREATE INDEX "MenuModifierOption_tenantId_idx" ON "MenuModifierOption"("tenantId");

-- CreateIndex
CREATE INDEX "MenuModifierOption_groupId_idx" ON "MenuModifierOption"("groupId");

-- CreateIndex
CREATE INDEX "ProductModifierGroup_tenantId_idx" ON "ProductModifierGroup"("tenantId");

-- CreateIndex
CREATE INDEX "ProductModifierGroup_groupId_idx" ON "ProductModifierGroup"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductModifierGroup_productId_groupId_key" ON "ProductModifierGroup"("productId", "groupId");

-- CreateIndex
CREATE UNIQUE INDEX "DiningPayment_externalId_key" ON "DiningPayment"("externalId");

-- CreateIndex
CREATE INDEX "DiningPayment_tenantId_idx" ON "DiningPayment"("tenantId");

-- CreateIndex
CREATE INDEX "DiningPayment_orderId_idx" ON "DiningPayment"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "DiningReservation_publicToken_key" ON "DiningReservation"("publicToken");

-- CreateIndex
CREATE INDEX "DiningReservation_tenantId_startsAt_idx" ON "DiningReservation"("tenantId", "startsAt");

-- CreateIndex
CREATE INDEX "DiningReservation_tableId_idx" ON "DiningReservation"("tableId");

-- CreateIndex
CREATE INDEX "DiningPriceRule_tenantId_idx" ON "DiningPriceRule"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "DiningOrder_publicToken_key" ON "DiningOrder"("publicToken");

-- AddForeignKey
ALTER TABLE "GastroSettings" ADD CONSTRAINT "GastroSettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GastroStaffProfile" ADD CONSTRAINT "GastroStaffProfile_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GastroStaffProfile" ADD CONSTRAINT "GastroStaffProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuModifierGroup" ADD CONSTRAINT "MenuModifierGroup_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuModifierOption" ADD CONSTRAINT "MenuModifierOption_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuModifierOption" ADD CONSTRAINT "MenuModifierOption_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "MenuModifierGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuModifierOption" ADD CONSTRAINT "MenuModifierOption_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductModifierGroup" ADD CONSTRAINT "ProductModifierGroup_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductModifierGroup" ADD CONSTRAINT "ProductModifierGroup_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductModifierGroup" ADD CONSTRAINT "ProductModifierGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "MenuModifierGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiningPayment" ADD CONSTRAINT "DiningPayment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiningPayment" ADD CONSTRAINT "DiningPayment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DiningOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiningReservation" ADD CONSTRAINT "DiningReservation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiningReservation" ADD CONSTRAINT "DiningReservation_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "DiningTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiningReservation" ADD CONSTRAINT "DiningReservation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DiningOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiningReservation" ADD CONSTRAINT "DiningReservation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiningPriceRule" ADD CONSTRAINT "DiningPriceRule_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

