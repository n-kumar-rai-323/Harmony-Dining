import {
  menuData,
  type DietaryType,
  type MenuCategory,
  type MenuItem,
} from '@/data/menu-data';
import { apiGet } from './client';

/* =========================================================
   Shapes returned by GET /api/public/menu
========================================================= */

type ApiMenuVariant = { name: string; price: number; isAvailable?: boolean };

type ApiMenuItem = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price: number | null;
  imageUrl: string | null;
  tags: string[];
  ingredients: string[];
  allergens?: string[];
  spiceLevel?: number | null;
  prepTimeMinutes?: number | null;
  subcategory?: string | null;
  dietary: DietaryType | null;
  dietaryLabel?: string | null;
  dietaryColor?: string | null;
  isAvailable: boolean;
  isFeatured: boolean;
  variants: ApiMenuVariant[];
  categoryName?: string;
};

type ApiMenuCategory = {
  id: string;
  slug: string;
  group: string;
  name: string;
  description: string | null;
  items: ApiMenuItem[];
};

type ApiMenuGroup = { key: string; name: string };

/* =========================================================
   Local fallback (the site's original static menu)
========================================================= */

function localVisibleCategories(): MenuCategory[] {
  return menuData
    .map((category) => ({
      ...category,
      items: category.items.filter((item) => item.status === 'VERIFIED'),
    }))
    .filter((category) => category.items.length > 0);
}

function apiItemToLocal(item: ApiMenuItem): MenuItem {
  return {
    name: item.name,
    price: item.price ?? undefined,
    description: item.description ?? undefined,
    variants:
      item.variants.length > 0
        ? item.variants.map((v) => ({ name: v.name, price: v.price }))
        : undefined,
    imageUrl: item.imageUrl,
    ingredients: item.ingredients,
    allergens: item.allergens ?? [],
    spiceLevel: item.spiceLevel ?? null,
    prepTimeMinutes: item.prepTimeMinutes ?? null,
    subcategory: item.subcategory ?? null,
    tags: item.tags,
    dietary: item.dietary,
    dietaryLabel: item.dietaryLabel ?? null,
    dietaryColor: item.dietaryColor ?? null,
    isAvailable: item.isAvailable,
    // The public API only ever returns published items.
    status: 'VERIFIED',
  };
}

/* =========================================================
   Public accessors
========================================================= */

/**
 * Full menu for the /menu page. API-driven; falls back to the static local
 * menu only when the API itself is unreachable — a real "no categories yet"
 * response from the admin-managed menu is shown as-is, not papered over.
 */
export async function getMenuCategories(): Promise<MenuCategory[]> {
  const data = await apiGet<{
    groups?: ApiMenuGroup[];
    categories: ApiMenuCategory[];
  }>(
    '/public/menu',
    { revalidate: 300 },
  );

  if (!data) {
    return localVisibleCategories();
  }

  const groupNames = new Map((data.groups ?? []).map((g) => [g.key, g.name]));

  return data.categories.map((category) => ({
    id: category.id,
    group: category.group,
    groupName: groupNames.get(category.group),
    name: category.name,
    items: category.items.map(apiItemToLocal),
  }));
}

export type FeaturedMenuItem = {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  imageUrl: string | null;
  categoryName: string | null;
  group: string | null;
};

/**
 * Featured items for the homepage section. When the API has none marked
 * featured (or is unavailable) this returns [], and the component keeps
 * its existing local behaviour.
 */
export async function getFeaturedMenuItems(
  limit = 8,
): Promise<FeaturedMenuItem[]> {
  const data = await apiGet<
    Array<ApiMenuItem & { categoryName?: string }>
  >(`/public/menu/featured?limit=${limit}`, { revalidate: 300 });

  if (!data || data.length === 0) return [];

  return data.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    price: item.price,
    imageUrl: item.imageUrl,
    categoryName: item.categoryName ?? null,
    group: null,
  }));
}
