import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface PublicMenuVariant {
  name: string;
  price: number;
  isAvailable: boolean;
}

export interface PublicMenuItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price: number | null;
  imageUrl: string | null;
  tags: string[];
  ingredients: string[];
  allergens: string[];
  /** Dietary option key (VEG, NON_VEG, EGG, VEGAN, JAIN, or a custom key). */
  dietary: string | null;
  dietaryLabel: string | null;
  dietaryColor: string | null;
  spiceLevel: number | null;
  prepTimeMinutes: number | null;
  subcategory: string | null;
  isAvailable: boolean;
  isFeatured: boolean;
  variants: PublicMenuVariant[];
  addOns: { name: string; price: number | null }[];
}

export interface PublicMenuGroup {
  key: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
}

export interface PublicMenuCategory {
  id: string;
  slug: string;
  /** Group key, e.g. FOOD / BEVERAGES / BAR or any admin-created group. */
  group: string;
  name: string;
  description: string | null;
  items: PublicMenuItem[];
}

const ITEM_PUBLIC_INCLUDE = {
  media: { select: { url: true, deletedAt: true } },
  dietaryOption: { select: { key: true, name: true, color: true, archivedAt: true } },
  subcategory: { select: { name: true, archivedAt: true } },
  variants: { orderBy: { sortOrder: 'asc' } },
  addOns: {
    orderBy: { sortOrder: 'asc' },
    include: { addOn: { select: { name: true, price: true, isActive: true, archivedAt: true } } },
  },
} satisfies Prisma.MenuItemInclude;

@Injectable()
export class MenuPublicService {
  constructor(private readonly prisma: PrismaService) {}

  /** Published, active categories + items, ready for the public menu page. */
  async getMenu(): Promise<{
    groups: PublicMenuGroup[];
    categories: PublicMenuCategory[];
  }> {
    const categories = await this.prisma.menuCategory.findMany({
      where: {
        status: 'PUBLISHED',
        isActive: true,
        deletedAt: null,
        groupConfig: { isActive: true, archivedAt: null },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        groupConfig: true,
        items: {
          where: { status: 'PUBLISHED', isActive: true, deletedAt: null },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          include: ITEM_PUBLIC_INCLUDE,
        },
      },
    });

    const shown = categories.filter((c) => c.items.length > 0);
    const groups = new Map<string, PublicMenuGroup & { order: number }>();
    for (const c of shown) {
      const g = c.groupConfig!;
      if (!groups.has(g.key)) {
        groups.set(g.key, {
          key: g.key,
          name: g.name,
          description: g.description,
          icon: g.icon,
          color: g.color,
          order: g.sortOrder,
        });
      }
    }

    return {
      groups: [...groups.values()]
        .sort((a, b) => a.order - b.order)
        .map(({ order: _order, ...g }) => g),
      categories: shown
        .sort(
          (a, b) =>
            a.groupConfig!.sortOrder - b.groupConfig!.sortOrder ||
            a.sortOrder - b.sortOrder ||
            a.name.localeCompare(b.name),
        )
        .map((c) => ({
          id: c.id,
          slug: c.slug,
          group: c.groupConfig!.key,
          name: c.name,
          description: c.description,
          items: c.items.map(toPublicItem),
        })),
    };
  }

  /** Featured published items for the homepage Featured Menu section. */
  async getFeatured(limit = 8): Promise<PublicMenuItem[]> {
    const items = await this.prisma.menuItem.findMany({
      where: {
        isFeatured: true,
        status: 'PUBLISHED',
        isActive: true,
        deletedAt: null,
        category: {
          status: 'PUBLISHED',
          isActive: true,
          deletedAt: null,
          groupConfig: { isActive: true, archivedAt: null },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
      take: Math.min(limit, 24),
      include: {
        ...ITEM_PUBLIC_INCLUDE,
        category: { select: { name: true } },
      },
    });
    return items.map(toPublicItem);
  }
}

type ItemRow = Prisma.MenuItemGetPayload<{
  include: typeof ITEM_PUBLIC_INCLUDE;
}> & { category?: { name: string } };

function toPublicItem(row: ItemRow): PublicMenuItem & { categoryName?: string } {
  const dietary =
    row.dietaryOption && !row.dietaryOption.archivedAt
      ? row.dietaryOption
      : null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    price: row.price == null ? null : Number(row.price),
    imageUrl: row.media && !row.media.deletedAt ? row.media.url : null,
    tags: row.tags,
    ingredients: row.ingredients,
    allergens: row.allergens,
    dietary: dietary?.key ?? null,
    dietaryLabel: dietary?.name ?? null,
    dietaryColor: dietary?.color ?? null,
    spiceLevel: row.spiceLevel,
    prepTimeMinutes: row.prepTimeMinutes,
    subcategory:
      row.subcategory && !row.subcategory.archivedAt
        ? row.subcategory.name
        : null,
    isAvailable: row.isAvailable,
    isFeatured: row.isFeatured,
    // Only active, priced variants are ever shown or orderable.
    variants: row.variants
      .filter((v) => v.isActive && v.price != null)
      .map((v) => ({
        name: v.label,
        price: Number(v.price),
        isAvailable: v.isAvailable,
      })),
    addOns: row.addOns
      .filter((a) => a.addOn.isActive && !a.addOn.archivedAt)
      .map((a) => ({
        name: a.addOn.name,
        price: a.addOn.price == null ? null : Number(a.addOn.price),
      })),
    ...(row.category ? { categoryName: row.category.name } : {}),
  };
}
