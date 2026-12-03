import type { MenuTemplate } from './template.types';

/** Generic starter for a new restaurant: structure only, no dishes or prices. */
export const genericStarterTemplate: MenuTemplate = {
  key: 'restaurant-starter',
  version: 1,
  name: 'Generic restaurant starter',
  description:
    'A few common categories with no items. Safe for any restaurant; edit freely afterwards.',
  tenantSpecific: false,
  variantGroups: [],
  categories: [
    { key: 'starters', name: 'Starters', groupKey: 'FOOD', items: [] },
    { key: 'main-course', name: 'Main Course', groupKey: 'FOOD', items: [] },
    { key: 'desserts-starter', name: 'Desserts', groupKey: 'FOOD', items: [] },
    { key: 'soft-drinks', name: 'Soft Drinks', groupKey: 'BEVERAGES', items: [] },
  ],
};

/** Explicit "start empty": applying it changes nothing. */
export const emptyTemplate: MenuTemplate = {
  key: 'empty',
  version: 1,
  name: 'Start with an empty menu',
  description: 'No categories or items are created.',
  tenantSpecific: false,
  variantGroups: [],
  categories: [],
};
