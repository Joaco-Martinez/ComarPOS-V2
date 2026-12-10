-- CreateEnum
CREATE TYPE "TableRequestType" AS ENUM ('PEDIDO', 'LLAMAR_MOZO', 'PEDIR_CUENTA');

-- CreateEnum
CREATE TYPE "TableRequestStatus" AS ENUM ('PENDIENTE', 'ACEPTADA', 'RECHAZADA');

-- AlterTable
ALTER TABLE "DiningTable" ADD COLUMN     "qrToken" TEXT;

-- CreateTable
CREATE TABLE "MenuSite" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "orderingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "requireApproval" BOOLEAN NOT NULL DEFAULT true,
    "allowCallWaiter" BOOLEAN NOT NULL DEFAULT true,
    "allowRequestBill" BOOLEAN NOT NULL DEFAULT true,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "welcomeText" TEXT,
    "footerText" TEXT,
    "logoUrl" TEXT,
    "coverUrl" TEXT,
    "phone" TEXT,
    "whatsapp" TEXT,
    "instagram" TEXT,
    "address" TEXT,
    "hoursText" TEXT,
    "theme" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuSite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuSection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "siteId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "availableFrom" TEXT,
    "availableTo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuSectionItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "sectionId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "displayName" TEXT,
    "description" TEXT,
    "imageUrl" TEXT,
    "badges" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuSectionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GastroProductFlag" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "productId" TEXT NOT NULL,
    "isSoldOut" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GastroProductFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TableRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "tableId" TEXT NOT NULL,
    "orderId" TEXT,
    "type" "TableRequestType" NOT NULL,
    "status" "TableRequestStatus" NOT NULL DEFAULT 'PENDIENTE',
    "items" JSONB,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "customerName" TEXT,
    "note" TEXT,
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,

    CONSTRAINT "TableRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MenuSite_tenantId_key" ON "MenuSite"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "MenuSite_slug_key" ON "MenuSite"("slug");

-- CreateIndex
CREATE INDEX "MenuSection_tenantId_idx" ON "MenuSection"("tenantId");

-- CreateIndex
CREATE INDEX "MenuSection_siteId_idx" ON "MenuSection"("siteId");

-- CreateIndex
CREATE INDEX "MenuSectionItem_tenantId_idx" ON "MenuSectionItem"("tenantId");

-- CreateIndex
CREATE INDEX "MenuSectionItem_productId_idx" ON "MenuSectionItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "MenuSectionItem_sectionId_productId_key" ON "MenuSectionItem"("sectionId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "GastroProductFlag_productId_key" ON "GastroProductFlag"("productId");

-- CreateIndex
CREATE INDEX "GastroProductFlag_tenantId_idx" ON "GastroProductFlag"("tenantId");

-- CreateIndex
CREATE INDEX "TableRequest_tenantId_status_idx" ON "TableRequest"("tenantId", "status");

-- CreateIndex
CREATE INDEX "TableRequest_tableId_idx" ON "TableRequest"("tableId");

-- CreateIndex
CREATE UNIQUE INDEX "DiningTable_qrToken_key" ON "DiningTable"("qrToken");

-- AddForeignKey
ALTER TABLE "MenuSite" ADD CONSTRAINT "MenuSite_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuSection" ADD CONSTRAINT "MenuSection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuSection" ADD CONSTRAINT "MenuSection_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "MenuSite"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuSectionItem" ADD CONSTRAINT "MenuSectionItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuSectionItem" ADD CONSTRAINT "MenuSectionItem_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "MenuSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuSectionItem" ADD CONSTRAINT "MenuSectionItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GastroProductFlag" ADD CONSTRAINT "GastroProductFlag_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GastroProductFlag" ADD CONSTRAINT "GastroProductFlag_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TableRequest" ADD CONSTRAINT "TableRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TableRequest" ADD CONSTRAINT "TableRequest_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "DiningTable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TableRequest" ADD CONSTRAINT "TableRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DiningOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TableRequest" ADD CONSTRAINT "TableRequest_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

