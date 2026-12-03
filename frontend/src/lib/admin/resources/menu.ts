import { adminApi } from '../api';
import type { Paginated } from '../types';

export const MENU_PATH = '/admin/menu';

export type PublishStatus = 'DRAFT' | 'PUBLISHED';
export type ReviewStatus = 'CONFIRMED' | 'PENDING_REVIEW';

/* -------------------- configuration entities -------------------- */

type ConfigBase = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  sortOrder: number;
  isActive: boolean;
  archivedAt: string | null;
};

export type MenuGroupConfig = ConfigBase & {
  _count?: { categories: number };
};

export type DietaryOption = ConfigBase & {
  _count?: { items: number };
};

export type MenuSubcategory = {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  isSuggested: boolean;
  archivedAt: string | null;
  _count?: { items: number };
};

export type MenuCategory = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  /** Legacy enum mirror; prefer groupId / groupConfig. */
  group: string | null;
  groupId: string | null;
  groupConfig: { id: string; key: string; name: string } | null;
  sortOrder: number;
  status: PublishStatus;
  isActive: boolean;
  deletedAt: string | null;
  subcategories: MenuSubcategory[];
  _count: { items: number };
};

export type VariantValue = {
  id: string;
  groupId: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
  archivedAt: string | null;
};

export type VariantGroup = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  archivedAt: string | null;
  values: VariantValue[];
  _count?: { items: number };
};

export type AddOn = {
  id: string;
  name: string;
  price: number | string | null;
  sortOrder: number;
  isActive: boolean;
  archivedAt: string | null;
};

/* ------------------------------ items ------------------------------ */

export type MenuVariant = {
  id?: string;
  /** Optional for combination variants; the server derives it from the chosen values. */
  label?: string;
  price: number | null;
  valueIds?: string[];
  mediaId?: string | null;
  isAvailable?: boolean;
  isActive?: boolean;
  sortOrder?: number;
};

export type ItemVariantGroupInput = { groupId: string; valueIds?: string[] };

export type MenuItem = {
  id: string;
  categoryId: string;
  subcategoryId: string | null;
  name: string;
  slug: string;
  description: string | null;
  price: number | null;
  mediaId: string | null;
  media: { id: string; url: string } | null;
  dietary: string | null;
  dietaryId: string | null;
  dietaryOption: {
    id: string;
    key: string;
    name: string;
    color: string | null;
    icon: string | null;
  } | null;
  status: PublishStatus;
  reviewStatus: ReviewStatus;
  isAvailable: boolean;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  tags: string[];
  ingredients: string[];
  allergens: string[];
  spiceLevel: number | null;
  prepTimeMinutes: number | null;
  deletedAt: string | null;
  category: {
    id: string;
    name: string;
    group: string | null;
    groupId: string | null;
    groupConfig: { id: string; key: string; name: string } | null;
  };
  subcategory: { id: string; name: string } | null;
  variants: MenuVariant[];
  variantGroups: { groupId: string; valueIds: string[]; group: { id: string; key: string; name: string } }[];
  addOns: { addOnId: string; addOn: { id: string; name: string; price: number | null } }[];
};

export type ItemInput = {
  categoryId: string;
  subcategoryId?: string | null;
  name: string;
  description?: string;
  price?: number | null;
  mediaId?: string | null;
  dietaryId?: string | null;
  isAvailable?: boolean;
  isFeatured?: boolean;
  isActive?: boolean;
  spiceLevel?: number | null;
  prepTimeMinutes?: number | null;
  tags?: string[];
  ingredients?: string[];
  allergens?: string[];
  addOnIds?: string[];
  variantGroups?: ItemVariantGroupInput[];
  variants?: MenuVariant[];
  confirmReview?: boolean;
};

export type CategoryInput = {
  name: string;
  groupId: string;
  description?: string;
  isActive?: boolean;
};

export type TemplateInfo = {
  key: string;
  version: number;
  name: string;
  description: string;
  tenantSpecific: boolean;
  counts: { categories: number; subcategories: number; items: number; variantGroups: number; variants: number };
};

export type TemplatePreview = {
  template: { key: string; version: number; name: string; description: string };
  totals: TemplateInfo['counts'];
  newItems: number;
  existingItems: number;
  categoriesAlreadyPresent: number;
  corrections: { from: string; to: string }[];
  reviewNotes: string[];
  notes: string[];
  items: { category: string; subcategory: string | null; name: string; variants: number; exists: boolean }[];
};

export type BulkAction =
  | 'publish'
  | 'unpublish'
  | 'archive'
  | 'restore'
  | 'available'
  | 'unavailable';

type Reorder = { items: { id: string; sortOrder: number }[] };

const P = MENU_PATH;
const arch = (a?: boolean) => (a ? '?archived=true' : '');

export const menuApi = {
  // categories
  listCategories: (archived?: boolean) =>
    adminApi.get<MenuCategory[]>(`${P}/categories${arch(archived)}`),
  createCategory: (body: CategoryInput) =>
    adminApi.post<MenuCategory>(`${P}/categories`, body),
  updateCategory: (id: string, body: Partial<CategoryInput>) =>
    adminApi.patch<MenuCategory>(`${P}/categories/${id}`, body),
  setCategoryPublished: (id: string, published: boolean) =>
    adminApi.post(`${P}/categories/${id}/${published ? 'publish' : 'unpublish'}`),
  deleteCategory: (id: string) => adminApi.delete(`${P}/categories/${id}`),
  restoreCategory: (id: string) => adminApi.post(`${P}/categories/${id}/restore`),
  reorderCategories: (body: Reorder) => adminApi.post(`${P}/categories/reorder`, body),

  // items
  listItems: (params: string) =>
    adminApi.get<Paginated<MenuItem>>(`${P}/items${params}`),
  createItem: (body: ItemInput) => adminApi.post<MenuItem>(`${P}/items`, body),
  updateItem: (id: string, body: Partial<ItemInput>) =>
    adminApi.patch<MenuItem>(`${P}/items/${id}`, body),
  setItemPublished: (id: string, published: boolean) =>
    adminApi.post(`${P}/items/${id}/${published ? 'publish' : 'unpublish'}`),
  deleteItem: (id: string) => adminApi.delete(`${P}/items/${id}`),
  restoreItem: (id: string) => adminApi.post(`${P}/items/${id}/restore`),
  reorderItems: (body: Reorder) => adminApi.post(`${P}/items/reorder`, body),
  bulkItems: (ids: string[], action: BulkAction) =>
    adminApi.post<{ updated: string[]; failed: { id: string; reason: string }[] }>(
      `${P}/items/bulk`,
      { ids, action },
    ),

  // groups
  listGroups: (archived?: boolean) =>
    adminApi.get<MenuGroupConfig[]>(`${P}/groups${arch(archived)}`),
  createGroup: (body: Partial<MenuGroupConfig> & { name: string }) =>
    adminApi.post<MenuGroupConfig>(`${P}/groups`, body),
  updateGroup: (id: string, body: Partial<MenuGroupConfig>) =>
    adminApi.patch<MenuGroupConfig>(`${P}/groups/${id}`, body),
  archiveGroup: (id: string) => adminApi.delete(`${P}/groups/${id}`),
  restoreGroup: (id: string) => adminApi.post(`${P}/groups/${id}/restore`),
  reorderGroups: (body: Reorder) => adminApi.post(`${P}/groups/reorder`, body),

  // dietary
  listDietary: (archived?: boolean) =>
    adminApi.get<DietaryOption[]>(`${P}/dietary${arch(archived)}`),
  createDietary: (body: Partial<DietaryOption> & { name: string }) =>
    adminApi.post<DietaryOption>(`${P}/dietary`, body),
  updateDietary: (id: string, body: Partial<DietaryOption>) =>
    adminApi.patch<DietaryOption>(`${P}/dietary/${id}`, body),
  archiveDietary: (id: string) => adminApi.delete(`${P}/dietary/${id}`),
  restoreDietary: (id: string) => adminApi.post(`${P}/dietary/${id}/restore`),
  reorderDietary: (body: Reorder) => adminApi.post(`${P}/dietary/reorder`, body),

  // subcategories
  listSubcategories: (categoryId?: string, archived?: boolean) =>
    adminApi.get<MenuSubcategory[]>(
      `${P}/subcategories?${[categoryId ? `categoryId=${categoryId}` : '', archived ? 'archived=true' : ''].filter(Boolean).join('&')}`,
    ),
  createSubcategory: (body: { categoryId: string; name: string; description?: string }) =>
    adminApi.post<MenuSubcategory>(`${P}/subcategories`, body),
  updateSubcategory: (id: string, body: Partial<MenuSubcategory>) =>
    adminApi.patch<MenuSubcategory>(`${P}/subcategories/${id}`, body),
  archiveSubcategory: (id: string) => adminApi.delete(`${P}/subcategories/${id}`),
  restoreSubcategory: (id: string) => adminApi.post(`${P}/subcategories/${id}/restore`),
  reorderSubcategories: (body: Reorder) => adminApi.post(`${P}/subcategories/reorder`, body),

  // variant groups
  listVariantGroups: (archived?: boolean) =>
    adminApi.get<VariantGroup[]>(`${P}/variant-groups${arch(archived)}`),
  createVariantGroup: (body: { name: string; description?: string; values?: { label: string }[] }) =>
    adminApi.post<VariantGroup>(`${P}/variant-groups`, body),
  updateVariantGroup: (
    id: string,
    body: { name?: string; description?: string | null; isActive?: boolean; values?: { id?: string; label: string }[] },
  ) => adminApi.patch<VariantGroup>(`${P}/variant-groups/${id}`, body),
  archiveVariantGroup: (id: string) => adminApi.delete(`${P}/variant-groups/${id}`),
  restoreVariantGroup: (id: string) => adminApi.post(`${P}/variant-groups/${id}/restore`),

  // add-ons
  listAddOns: (archived?: boolean) =>
    adminApi.get<AddOn[]>(`${P}/add-ons${arch(archived)}`),
  createAddOn: (body: { name: string; price?: number | null }) =>
    adminApi.post<AddOn>(`${P}/add-ons`, body),
  updateAddOn: (id: string, body: { name?: string; price?: number | null; isActive?: boolean }) =>
    adminApi.patch<AddOn>(`${P}/add-ons/${id}`, body),
  archiveAddOn: (id: string) => adminApi.delete(`${P}/add-ons/${id}`),
  restoreAddOn: (id: string) => adminApi.post(`${P}/add-ons/${id}/restore`),

  // templates
  listTemplates: () => adminApi.get<TemplateInfo[]>(`${P}/templates`),
  previewTemplate: (key: string) =>
    adminApi.get<TemplatePreview>(`${P}/templates/${key}/preview`),
  applyTemplate: (key: string, version: number) =>
    adminApi.post<{
      template: string;
      version: number;
      created: TemplateInfo['counts'];
      skipped: TemplateInfo['counts'];
    }>(`${P}/templates/${key}/apply`, { version }),
};

export function formatPrice(item: Pick<MenuItem, 'price' | 'variants'>) {
  const priced = item.variants
    .filter((v) => v.isActive !== false && v.price != null)
    .map((v) => Number(v.price))
    .sort((a, b) => a - b);
  if (priced.length > 0) {
    return `Rs ${priced[0]}${priced.length > 1 && priced[priced.length - 1] !== priced[0] ? `–${priced[priced.length - 1]}` : ''}`;
  }
  if (item.price != null) return `Rs ${item.price}`;
  return '—';
}

/** Why an item cannot be published yet, mirroring the API's publish gate. */
export function publishBlocker(item: MenuItem): string | null {
  if (item.reviewStatus === 'PENDING_REVIEW') return 'Needs review';
  if (!item.isActive) return 'Inactive';
  const active = item.variants.filter((v) => v.isActive !== false);
  if (active.some((v) => v.price == null)) return 'Variant prices missing';
  if (item.price == null && active.length === 0) return 'Price missing';
  return null;
}

/** Colour for a dietary option; falls back to the neutral grey. */
export function dietaryColor(opt: { color: string | null; key: string } | null | undefined): string {
  if (opt?.color) return opt.color;
  switch (opt?.key) {
    case 'VEG':
      return '#2e7d32';
    case 'NON_VEG':
      return '#c62828';
    case 'EGG':
      return '#f9a825';
    default:
      return '#9e9e9e';
  }
}
