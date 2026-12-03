import * as yup from 'yup';

/* =========================================================
   MENU ITEM SCHEMA
   Mirrors backend CreateItemDto / UpdateItemDto
   (backend/src/menu/dto.ts).

   Price is optional: an item without a price is saved as a
   draft and the API refuses to publish it until it has one.
========================================================= */

export const menuVariantSchema = yup.object({
  id: yup.string().optional(),
  label: yup
    .string()
    .trim()
    .max(120, 'Portion name must be under 120 characters')
    .default(''),
  // Raw text; '' means "price not set yet".
  price: yup
    .string()
    .default('')
    .test('price', 'Price must be 0 or more', (v) => v === '' || v == null || Number(v) >= 0),
  valueIds: yup.array(yup.string().required()).default([]),
  isAvailable: yup.boolean().default(true),
  isActive: yup.boolean().default(true),
});

export const menuItemSchema = yup
  .object({
    categoryId: yup.string().required('Category is required'),
    subcategoryId: yup.string().default(''),

    name: yup
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(160, 'Name must be under 160 characters')
      .required('Name is required'),

    description: yup
      .string()
      .trim()
      .max(1000, 'Description must be under 1000 characters')
      .optional(),

    mediaId: yup.string().default(''),
    dietaryId: yup.string().default(''),

    isAvailable: yup.boolean().default(true),
    isFeatured: yup.boolean().default(false),
    isActive: yup.boolean().default(true),
    confirmReview: yup.boolean().default(false),

    priceMode: yup
      .mixed<'number' | 'variants'>()
      .oneOf(['number', 'variants'])
      .required(),

    price: yup
      .string()
      .default('')
      .test('price', 'Price must be 0 or more', (v) => v === '' || v == null || Number(v) >= 0),

    spiceLevel: yup.string().default(''),
    prepTimeMinutes: yup
      .string()
      .default('')
      .test('prep', 'Enter whole minutes (0–600)', (v) => v === '' || v == null || (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 600)),

    // Kept as raw comma-separated text in the form; split into arrays on submit.
    tags: yup.string().default(''),
    ingredients: yup.string().default(''),
    allergens: yup.string().default(''),

    addOnIds: yup.array(yup.string().required()).default([]),
    variantGroupIds: yup.array(yup.string().required()).max(6).default([]),
    // groupId -> restricted value ids (empty/missing = all values of the group)
    variantGroupValues: yup.mixed<Record<string, string[]>>().default({}),

    variants: yup.array(menuVariantSchema).max(200, 'Up to 200 portions').default([]),
  })
  .test('variant-labels', 'Every portion needs a name', function check(value) {
    if (value.priceMode !== 'variants' || (value.variantGroupIds?.length ?? 0) > 0) return true;
    const bad = (value.variants ?? []).findIndex((v) => !v.label?.trim());
    return bad === -1
      ? true
      : this.createError({ path: `variants.${bad}.label`, message: 'Portion name is required' });
  });

export type MenuItemFormValues = yup.InferType<typeof menuItemSchema>;

export const MENU_ITEM_LIMITS = {
  name: 160,
  description: 1000,
  variantLabel: 120,
  variantsMax: 200,
};
