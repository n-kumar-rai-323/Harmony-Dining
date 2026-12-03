import * as yup from 'yup';

/* =========================================================
   MENU CATEGORY SCHEMA
   Mirrors backend CreateCategoryDto / UpdateCategoryDto
   (backend/src/menu/dto.ts). The group is chosen from the
   configurable group list, so it is an id, not an enum.
========================================================= */

export const menuCategorySchema = yup.object({
  name: yup
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(120, 'Name must be under 120 characters')
    .required('Name is required'),

  groupId: yup.string().required('Group is required'),

  description: yup
    .string()
    .trim()
    .max(500, 'Description must be under 500 characters')
    .optional(),
});

export type MenuCategoryFormValues = yup.InferType<typeof menuCategorySchema>;

export const MENU_CATEGORY_LIMITS = {
  name: 120,
  description: 500,
};
