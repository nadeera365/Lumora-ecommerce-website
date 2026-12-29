-- This migration adds catalog metadata and unique SKUs while preserving existing product records.
ALTER TABLE "Product"
  ADD COLUMN "images" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "priceLkr" INTEGER NOT NULL DEFAULT 3500,
  ADD COLUMN "isFeatured" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Product" ALTER COLUMN "priceLkr" DROP DEFAULT;

ALTER TABLE "ProductVariant" ADD COLUMN "sku" TEXT;
UPDATE "ProductVariant" SET "sku" = 'LEGACY-' || "id" WHERE "sku" IS NULL;
ALTER TABLE "ProductVariant" ALTER COLUMN "sku" SET NOT NULL;
CREATE UNIQUE INDEX "ProductVariant_sku_key" ON "ProductVariant"("sku");
