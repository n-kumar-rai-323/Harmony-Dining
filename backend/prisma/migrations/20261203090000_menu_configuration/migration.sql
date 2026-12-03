-- CreateEnum
CREATE TYPE "MenuReviewStatus" AS ENUM ('CONFIRMED', 'PENDING_REVIEW');

-- AlterTable
ALTER TABLE "menu_categories" ADD COLUMN     "color" TEXT,
ADD COLUMN     "groupId" TEXT,
ADD COLUMN     "icon" TEXT,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sourceKey" TEXT,
ALTER COLUMN "group" DROP NOT NULL;

-- AlterTable
ALTER TABLE "menu_item_variants" ADD COLUMN     "comboKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "isAvailable" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "mediaId" TEXT,
ALTER COLUMN "price" DROP NOT NULL;

-- AlterTable
ALTER TABLE "menu_items" ADD COLUMN     "allergens" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "dietaryId" TEXT,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "prepTimeMinutes" INTEGER,
ADD COLUMN     "reviewStatus" "MenuReviewStatus" NOT NULL DEFAULT 'CONFIRMED',
ADD COLUMN     "sourceKey" TEXT,
ADD COLUMN     "spiceLevel" INTEGER,
ADD COLUMN     "subcategoryId" TEXT,
ALTER COLUMN "mediaId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "menu_groups" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "color" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sourceKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "menu_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dietary_options" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "color" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sourceKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "dietary_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_subcategories" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isSuggested" BOOLEAN NOT NULL DEFAULT false,
    "sourceKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "menu_subcategories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_variant_groups" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sourceKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "menu_variant_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_variant_values" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "menu_variant_values_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_item_variant_groups" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "valueIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "menu_item_variant_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_item_variant_options" (
    "variantId" TEXT NOT NULL,
    "valueId" TEXT NOT NULL,

    CONSTRAINT "menu_item_variant_options_pkey" PRIMARY KEY ("variantId","valueId")
);

-- CreateTable
CREATE TABLE "menu_add_ons" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" DECIMAL(10,2),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "menu_add_ons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_item_add_ons" (
    "itemId" TEXT NOT NULL,
    "addOnId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "menu_item_add_ons_pkey" PRIMARY KEY ("itemId","addOnId")
);

-- CreateTable
CREATE TABLE "menu_template_applications" (
    "id" TEXT NOT NULL,
    "templateKey" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "appliedById" TEXT,
    "summary" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "menu_template_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "menu_groups_key_key" ON "menu_groups"("key");

-- CreateIndex
CREATE UNIQUE INDEX "menu_groups_sourceKey_key" ON "menu_groups"("sourceKey");

-- CreateIndex
CREATE INDEX "menu_groups_sortOrder_idx" ON "menu_groups"("sortOrder");

-- CreateIndex
CREATE INDEX "menu_groups_archivedAt_idx" ON "menu_groups"("archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "dietary_options_key_key" ON "dietary_options"("key");

-- CreateIndex
CREATE UNIQUE INDEX "dietary_options_sourceKey_key" ON "dietary_options"("sourceKey");

-- CreateIndex
CREATE INDEX "dietary_options_sortOrder_idx" ON "dietary_options"("sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "menu_subcategories_sourceKey_key" ON "menu_subcategories"("sourceKey");

-- CreateIndex
CREATE INDEX "menu_subcategories_categoryId_sortOrder_idx" ON "menu_subcategories"("categoryId", "sortOrder");

-- CreateIndex
CREATE INDEX "menu_subcategories_archivedAt_idx" ON "menu_subcategories"("archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "menu_subcategories_categoryId_slug_key" ON "menu_subcategories"("categoryId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "menu_variant_groups_key_key" ON "menu_variant_groups"("key");

-- CreateIndex
CREATE UNIQUE INDEX "menu_variant_groups_sourceKey_key" ON "menu_variant_groups"("sourceKey");

-- CreateIndex
CREATE INDEX "menu_variant_values_groupId_sortOrder_idx" ON "menu_variant_values"("groupId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "menu_variant_values_groupId_label_key" ON "menu_variant_values"("groupId", "label");

-- CreateIndex
CREATE UNIQUE INDEX "menu_item_variant_groups_itemId_groupId_key" ON "menu_item_variant_groups"("itemId", "groupId");

-- CreateIndex
CREATE INDEX "menu_item_variant_options_valueId_idx" ON "menu_item_variant_options"("valueId");

-- CreateIndex
CREATE UNIQUE INDEX "menu_add_ons_name_key" ON "menu_add_ons"("name");

-- CreateIndex
CREATE INDEX "menu_template_applications_templateKey_idx" ON "menu_template_applications"("templateKey");

-- CreateIndex
CREATE UNIQUE INDEX "menu_categories_sourceKey_key" ON "menu_categories"("sourceKey");

-- CreateIndex
CREATE INDEX "menu_categories_groupId_sortOrder_idx" ON "menu_categories"("groupId", "sortOrder");

-- CreateIndex
CREATE INDEX "menu_item_variants_mediaId_idx" ON "menu_item_variants"("mediaId");

-- CreateIndex
CREATE UNIQUE INDEX "menu_item_variants_itemId_comboKey_label_key" ON "menu_item_variants"("itemId", "comboKey", "label");

-- CreateIndex
CREATE UNIQUE INDEX "menu_items_sourceKey_key" ON "menu_items"("sourceKey");

-- CreateIndex
CREATE INDEX "menu_items_subcategoryId_idx" ON "menu_items"("subcategoryId");

-- CreateIndex
CREATE INDEX "menu_items_dietaryId_idx" ON "menu_items"("dietaryId");

-- AddForeignKey
ALTER TABLE "menu_categories" ADD CONSTRAINT "menu_categories_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "menu_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_subcategories" ADD CONSTRAINT "menu_subcategories_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "menu_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_subcategoryId_fkey" FOREIGN KEY ("subcategoryId") REFERENCES "menu_subcategories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_dietaryId_fkey" FOREIGN KEY ("dietaryId") REFERENCES "dietary_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_variant_values" ADD CONSTRAINT "menu_variant_values_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "menu_variant_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_variant_groups" ADD CONSTRAINT "menu_item_variant_groups_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_variant_groups" ADD CONSTRAINT "menu_item_variant_groups_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "menu_variant_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_variants" ADD CONSTRAINT "menu_item_variants_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_variant_options" ADD CONSTRAINT "menu_item_variant_options_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "menu_item_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_variant_options" ADD CONSTRAINT "menu_item_variant_options_valueId_fkey" FOREIGN KEY ("valueId") REFERENCES "menu_variant_values"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_add_ons" ADD CONSTRAINT "menu_item_add_ons_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_add_ons" ADD CONSTRAINT "menu_item_add_ons_addOnId_fkey" FOREIGN KEY ("addOnId") REFERENCES "menu_add_ons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ============================================================
-- Defaults + backfill (idempotent, never overwrites existing rows)
-- ============================================================

INSERT INTO "menu_groups" ("id","key","name","description","sortOrder","isActive","updatedAt") VALUES
  ('mgrp_food','FOOD','Food','Kitchen dishes',0,true,CURRENT_TIMESTAMP),
  ('mgrp_beverages','BEVERAGES','Beverages','Non-alcoholic drinks',1,true,CURRENT_TIMESTAMP),
  ('mgrp_bar','BAR','Bar','Alcoholic drinks',2,true,CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "dietary_options" ("id","key","name","description","color","sortOrder","isActive","updatedAt") VALUES
  ('mdiet_none','NONE','None','No dietary classification',NULL,0,true,CURRENT_TIMESTAMP),
  ('mdiet_veg','VEG','Veg','Vegetarian','#2e7d32',1,true,CURRENT_TIMESTAMP),
  ('mdiet_non_veg','NON_VEG','Non-veg','Contains meat or fish','#c62828',2,true,CURRENT_TIMESTAMP),
  ('mdiet_egg','EGG','Egg','Contains egg','#f9a825',3,true,CURRENT_TIMESTAMP),
  ('mdiet_vegan','VEGAN','Vegan','No animal products','#558b2f',4,true,CURRENT_TIMESTAMP),
  ('mdiet_jain','JAIN','Jain','Jain-friendly','#6a1b9a',5,true,CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

UPDATE "menu_categories" c
SET "groupId" = g."id"
FROM "menu_groups" g
WHERE c."groupId" IS NULL AND c."group" IS NOT NULL AND g."key" = c."group"::text;

UPDATE "menu_items" i
SET "dietaryId" = d."id"
FROM "dietary_options" d
WHERE i."dietaryId" IS NULL AND i."dietary" IS NOT NULL AND d."key" = i."dietary"::text;
