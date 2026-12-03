import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PublishStatus } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { AuditService, type AuditContext } from '../audit/audit.service';
import { uniqueSlug } from '../common/slug.util';
import { paginate } from '../common/pagination';
import type {
  BulkItemsDto,
  CreateCategoryDto,
  CreateItemDto,
  ItemQueryDto,
  ReorderDto,
  UpdateCategoryDto,
  UpdateItemDto,
  VariantDto,
} from './dto';

const LEGACY_GROUPS = ['FOOD', 'BEVERAGES', 'BAR'] as const;
const LEGACY_DIETARY = ['VEG', 'NON_VEG', 'EGG'] as const;

export const ITEM_INCLUDE = {
  category: {
    select: {
      id: true,
      name: true,
      group: true,
      groupId: true,
      groupConfig: { select: { id: true, key: true, name: true } },
    },
  },
  subcategory: { select: { id: true, name: true } },
  media: { select: { id: true, url: true } },
  dietaryOption: {
    select: { id: true, key: true, name: true, color: true, icon: true },
  },
  variants: {
    orderBy: { sortOrder: 'asc' },
    include: {
      options: { select: { valueId: true } },
      media: { select: { id: true, url: true } },
    },
  },
  variantGroups: {
    orderBy: { sortOrder: 'asc' },
    include: { group: { select: { id: true, key: true, name: true } } },
  },
  addOns: {
    orderBy: { sortOrder: 'asc' },
    include: { addOn: { select: { id: true, name: true, price: true } } },
  },
} satisfies Prisma.MenuItemInclude;

type ItemRow = Prisma.MenuItemGetPayload<{ include: typeof ITEM_INCLUDE }>;

interface PreparedVariant {
  id?: string;
  label: string;
  price: number | null;
  mediaId: string | null;
  isAvailable: boolean;
  isActive: boolean;
  sortOrder: number;
  comboKey: string;
  valueIds: string[];
}

@Injectable()
export class MenuService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ============ CATEGORIES ============

  listCategories(includeArchived = false) {
    return this.prisma.menuCategory.findMany({
      where: includeArchived ? {} : { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        groupConfig: { select: { id: true, key: true, name: true } },
        subcategories: {
          where: includeArchived ? {} : { archivedAt: null },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
        _count: { select: { items: { where: { deletedAt: null } } } },
      },
    });
  }

  async createCategory(dto: CreateCategoryDto, ctx: AuditContext) {
    const group = await this.resolveGroup(dto.groupId, dto.group);
    const slug = await uniqueSlug(dto.name, (s) =>
      this.prisma.menuCategory
        .findUnique({ where: { slug: s } })
        .then(Boolean),
    );

    const created = await this.prisma.menuCategory.create({
      data: {
        name: dto.name.trim(),
        slug,
        groupId: group.id,
        group: legacyGroup(group.key),
        description: dto.description?.trim() || null,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
    });

    await this.audit.record({
      ...ctx,
      action: 'menu_category.create',
      entityType: 'MenuCategory',
      entityId: created.id,
      after: created,
    });
    return created;
  }

  async updateCategory(id: string, dto: UpdateCategoryDto, ctx: AuditContext) {
    const before = await this.requireCategory(id);
    const group =
      dto.groupId || dto.group
        ? await this.resolveGroup(dto.groupId, dto.group)
        : null;
    const updated = await this.prisma.menuCategory.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        groupId: group?.id,
        group: group ? legacyGroup(group.key) : undefined,
        description:
          dto.description === undefined
            ? undefined
            : dto.description.trim() || null,
        icon: dto.icon,
        color: dto.color,
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      },
    });
    await this.audit.record({
      ...ctx,
      action: 'menu_category.update',
      entityType: 'MenuCategory',
      entityId: id,
      before,
      after: updated,
    });
    return updated;
  }

  async setCategoryStatus(
    id: string,
    status: PublishStatus,
    ctx: AuditContext,
  ) {
    const before = await this.requireCategory(id);
    if (before.status === status) return before;
    const updated = await this.prisma.menuCategory.update({
      where: { id },
      data: { status },
    });
    await this.audit.record({
      ...ctx,
      action: `menu_category.${status === 'PUBLISHED' ? 'publish' : 'unpublish'}`,
      entityType: 'MenuCategory',
      entityId: id,
      before: { status: before.status },
      after: { status },
    });
    return updated;
  }

  async reorderCategories(dto: ReorderDto, ctx: AuditContext) {
    await this.prisma.$transaction(
      dto.items.map((e) =>
        this.prisma.menuCategory.update({
          where: { id: e.id },
          data: { sortOrder: e.sortOrder },
        }),
      ),
    );
    await this.audit.record({
      ...ctx,
      action: 'menu_category.reorder',
      entityType: 'MenuCategory',
      after: { order: dto.items },
    });
  }

  /** Archive: soft-deletes the category, its items and its subcategories together. */
  async deleteCategory(id: string, ctx: AuditContext) {
    const before = await this.requireCategory(id);
    const now = new Date();
    const [, itemsUpdated] = await this.prisma.$transaction([
      this.prisma.menuCategory.update({
        where: { id },
        data: { deletedAt: now, status: 'DRAFT' },
      }),
      this.prisma.menuItem.updateMany({
        where: { categoryId: id, deletedAt: null },
        data: { deletedAt: now, status: 'DRAFT', isFeatured: false },
      }),
      this.prisma.menuSubcategory.updateMany({
        where: { categoryId: id, archivedAt: null },
        data: { archivedAt: now },
      }),
    ]);
    await this.audit.record({
      ...ctx,
      action: 'menu_category.delete',
      entityType: 'MenuCategory',
      entityId: id,
      before: { name: before.name, groupId: before.groupId },
      after: { softDeletedItems: itemsUpdated.count },
    });
  }

  /** Restore a category plus whatever was archived together with it. */
  async restoreCategory(id: string, ctx: AuditContext) {
    const row = await this.prisma.menuCategory.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Menu category not found');
    if (!row.deletedAt) return row;
    if (row.groupId) {
      const g = await this.prisma.menuGroupConfig.findUnique({
        where: { id: row.groupId },
      });
      if (g?.archivedAt) {
        throw new ConflictException(
          'Restore the archived group first, or move the category to another group.',
        );
      }
    }
    const at = row.deletedAt;
    const [restored] = await this.prisma.$transaction([
      this.prisma.menuCategory.update({
        where: { id },
        data: { deletedAt: null },
      }),
      this.prisma.menuItem.updateMany({
        where: { categoryId: id, deletedAt: at },
        data: { deletedAt: null },
      }),
      this.prisma.menuSubcategory.updateMany({
        where: { categoryId: id, archivedAt: at },
        data: { archivedAt: null },
      }),
    ]);
    await this.audit.record({
      ...ctx,
      action: 'menu_category.restore',
      entityType: 'MenuCategory',
      entityId: id,
    });
    return restored;
  }

  // ============ ITEMS ============

  async listItems(query: ItemQueryDto) {
    const where: Prisma.MenuItemWhereInput = {
      deletedAt: query.archived ? { not: null } : null,
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.subcategoryId ? { subcategoryId: query.subcategoryId } : {}),
      ...(query.groupId ? { category: { groupId: query.groupId } } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.needsReview ? { reviewStatus: 'PENDING_REVIEW' as const } : {}),
      ...(query.isAvailable !== undefined
        ? { isAvailable: query.isAvailable }
        : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.menuItem.findMany({
        where,
        include: ITEM_INCLUDE,
        orderBy: [{ categoryId: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.menuItem.count({ where }),
    ]);

    return paginate(
      rows.map(serializeItem),
      total,
      query.page,
      query.pageSize,
    );
  }

  async getItem(id: string) {
    const row = await this.prisma.menuItem.findFirst({
      where: { id, deletedAt: null },
      include: ITEM_INCLUDE,
    });
    if (!row) throw new NotFoundException('Menu item not found');
    return serializeItem(row);
  }

  async createItem(dto: CreateItemDto, ctx: AuditContext) {
    const category = await this.requireCategory(dto.categoryId);
    if (!category.isActive) {
      throw new BadRequestException('The selected category is inactive.');
    }
    await this.assertMediaExists(dto.mediaId);
    await this.assertSubcategory(dto.subcategoryId, dto.categoryId);
    const dietary = await this.resolveDietary(dto.dietaryId, dto.dietary);
    const addOnIds = await this.assertAddOns(dto.addOnIds);
    const vgroups = await this.loadVariantGroups(dto.variantGroups);
    const variants = await this.prepareVariants(vgroups, dto.variants);

    const slug = await uniqueSlug(dto.name, (s) =>
      this.prisma.menuItem
        .findFirst({ where: { categoryId: dto.categoryId, slug: s } })
        .then(Boolean),
    );

    const id = await this.prisma.$transaction(async (tx) => {
      const item = await tx.menuItem.create({
        data: {
          categoryId: dto.categoryId,
          subcategoryId: dto.subcategoryId ?? null,
          name: dto.name.trim(),
          slug,
          description: dto.description?.trim() || null,
          price: dto.price ?? null,
          mediaId: dto.mediaId ?? null,
          dietaryId: dietary?.id ?? null,
          dietary: dietary ? legacyDietary(dietary.key) : null,
          isAvailable: dto.isAvailable ?? true,
          isFeatured: dto.isFeatured ?? false,
          isActive: dto.isActive ?? true,
          sortOrder: dto.sortOrder ?? 0,
          spiceLevel: dto.spiceLevel ?? null,
          prepTimeMinutes: dto.prepTimeMinutes ?? null,
          tags: dto.tags ?? [],
          ingredients: dto.ingredients ?? [],
          allergens: dto.allergens ?? [],
        },
      });
      await this.writeRelations(tx, item.id, {
        vgroups: dto.variantGroups,
        variants,
        addOnIds,
        replaceGroups: true,
        replaceVariants: true,
        replaceAddOns: true,
      });
      return item.id;
    });

    const created = await this.loadItem(id);
    await this.audit.record({
      ...ctx,
      action: 'menu_item.create',
      entityType: 'MenuItem',
      entityId: id,
      after: serializeItem(created),
    });
    return serializeItem(created);
  }

  async updateItem(id: string, dto: UpdateItemDto, ctx: AuditContext) {
    const before = await this.prisma.menuItem.findFirst({
      where: { id, deletedAt: null },
      include: ITEM_INCLUDE,
    });
    if (!before) throw new NotFoundException('Menu item not found');

    const categoryId = dto.categoryId ?? before.categoryId;
    if (dto.categoryId && dto.categoryId !== before.categoryId) {
      const c = await this.requireCategory(dto.categoryId);
      if (!c.isActive) {
        throw new BadRequestException('The selected category is inactive.');
      }
    }
    if (dto.mediaId) await this.assertMediaExists(dto.mediaId);

    // Subcategory must belong to the (possibly new) category. Changing the
    // category without choosing a subcategory clears the old one.
    let subcategoryId: string | null | undefined = dto.subcategoryId;
    if (subcategoryId === undefined && categoryId !== before.categoryId) {
      subcategoryId = null;
    }
    if (subcategoryId) await this.assertSubcategory(subcategoryId, categoryId);

    const dietary =
      dto.dietaryId !== undefined || dto.dietary !== undefined
        ? await this.resolveDietary(dto.dietaryId, dto.dietary)
        : undefined;
    const addOnIds =
      dto.addOnIds !== undefined ? await this.assertAddOns(dto.addOnIds) : undefined;

    let prepared: PreparedVariant[] | undefined;
    let vgroupsInput = dto.variantGroups;
    if (dto.variantGroups !== undefined || dto.variants !== undefined) {
      if (dto.variantGroups !== undefined && dto.variants === undefined) {
        const hasCombos = before.variants.some((v) => v.options.length > 0);
        if (hasCombos || dto.variantGroups.length > 0) {
          throw new BadRequestException(
            'Send the variants together with the variant groups so every combination stays valid.',
          );
        }
      }
      const effectiveGroups =
        dto.variantGroups ??
        before.variantGroups.map((g) => ({
          groupId: g.groupId,
          valueIds: g.valueIds,
        }));
      vgroupsInput = effectiveGroups;
      const vgroups = await this.loadVariantGroups(effectiveGroups);
      prepared = await this.prepareVariants(
        vgroups,
        dto.variants ??
          before.variants.map((v) => ({
            id: v.id,
            label: v.label,
            price: v.price == null ? null : Number(v.price),
            valueIds: v.options.map((o) => o.valueId),
            mediaId: v.mediaId,
            isAvailable: v.isAvailable,
            isActive: v.isActive,
            sortOrder: v.sortOrder,
          })),
      );
    }

    const confirm = dto.confirmReview === true;
    const updatedId = await this.prisma.$transaction(async (tx) => {
      await tx.menuItem.update({
        where: { id },
        data: {
          categoryId: dto.categoryId,
          subcategoryId,
          name: dto.name?.trim(),
          description:
            dto.description === undefined
              ? undefined
              : dto.description.trim() || null,
          price: dto.price,
          mediaId: dto.mediaId,
          dietaryId: dietary === undefined ? undefined : (dietary?.id ?? null),
          dietary:
            dietary === undefined
              ? undefined
              : dietary
                ? legacyDietary(dietary.key)
                : null,
          isAvailable: dto.isAvailable,
          isFeatured: dto.isFeatured,
          isActive: dto.isActive,
          sortOrder: dto.sortOrder,
          spiceLevel: dto.spiceLevel,
          prepTimeMinutes: dto.prepTimeMinutes,
          tags: dto.tags,
          ingredients: dto.ingredients,
          allergens: dto.allergens,
          reviewStatus: confirm ? 'CONFIRMED' : undefined,
        },
      });
      await this.writeRelations(tx, id, {
        vgroups: vgroupsInput,
        variants: prepared ?? [],
        addOnIds: addOnIds ?? [],
        replaceGroups: dto.variantGroups !== undefined,
        replaceVariants: prepared !== undefined,
        replaceAddOns: addOnIds !== undefined,
      });
      return id;
    });

    const updated = await this.loadItem(updatedId);
    // An item must stay publishable: unpublish it if an edit broke that.
    if (updated.status === 'PUBLISHED' && !isPublishable(updated)) {
      await this.prisma.menuItem.update({
        where: { id },
        data: { status: 'DRAFT' },
      });
      updated.status = 'DRAFT';
    }
    await this.audit.record({
      ...ctx,
      action: 'menu_item.update',
      entityType: 'MenuItem',
      entityId: id,
      before: serializeItem(before),
      after: serializeItem(updated),
    });
    return serializeItem(updated);
  }

  async setItemStatus(id: string, status: PublishStatus, ctx: AuditContext) {
    const before = await this.loadItem(id).catch(() => null);
    if (!before) throw new NotFoundException('Menu item not found');
    if (before.status === status) return this.getItem(id);
    if (status === 'PUBLISHED') this.assertPublishable(before);
    await this.prisma.menuItem.update({ where: { id }, data: { status } });
    await this.audit.record({
      ...ctx,
      action: `menu_item.${status === 'PUBLISHED' ? 'publish' : 'unpublish'}`,
      entityType: 'MenuItem',
      entityId: id,
      before: { status: before.status },
      after: { status },
    });
    return this.getItem(id);
  }

  async bulkItems(dto: BulkItemsDto, ctx: AuditContext) {
    const updated: string[] = [];
    const failed: { id: string; reason: string }[] = [];
    for (const id of dto.ids) {
      try {
        switch (dto.action) {
          case 'publish':
            await this.setItemStatus(id, 'PUBLISHED', ctx);
            break;
          case 'unpublish':
            await this.setItemStatus(id, 'DRAFT', ctx);
            break;
          case 'archive':
            await this.deleteItem(id, ctx);
            break;
          case 'restore':
            await this.restoreItem(id, ctx);
            break;
          case 'available':
          case 'unavailable':
            await this.prisma.menuItem.update({
              where: { id },
              data: { isAvailable: dto.action === 'available' },
            });
            break;
        }
        updated.push(id);
      } catch (e) {
        failed.push({
          id,
          reason: e instanceof Error ? e.message : 'Failed',
        });
      }
    }
    await this.audit.record({
      ...ctx,
      action: `menu_item.bulk_${dto.action}`,
      entityType: 'MenuItem',
      after: { updated: updated.length, failed: failed.length },
    });
    return { updated, failed };
  }

  async reorderItems(dto: ReorderDto, ctx: AuditContext) {
    await this.prisma.$transaction(
      dto.items.map((e) =>
        this.prisma.menuItem.update({
          where: { id: e.id },
          data: { sortOrder: e.sortOrder },
        }),
      ),
    );
    await this.audit.record({
      ...ctx,
      action: 'menu_item.reorder',
      entityType: 'MenuItem',
      after: { order: dto.items },
    });
  }

  async deleteItem(id: string, ctx: AuditContext) {
    const before = await this.prisma.menuItem.findFirst({
      where: { id, deletedAt: null },
    });
    if (!before) throw new NotFoundException('Menu item not found');
    await this.prisma.menuItem.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'DRAFT', isFeatured: false },
    });
    await this.audit.record({
      ...ctx,
      action: 'menu_item.delete',
      entityType: 'MenuItem',
      entityId: id,
      before: { name: before.name, categoryId: before.categoryId },
    });
  }

  async restoreItem(id: string, ctx: AuditContext) {
    const row = await this.prisma.menuItem.findUnique({
      where: { id },
      include: { category: true, subcategory: true },
    });
    if (!row) throw new NotFoundException('Menu item not found');
    if (!row.deletedAt) return this.getItem(id);
    if (row.category.deletedAt) {
      throw new ConflictException('Restore the item’s category first.');
    }
    await this.prisma.menuItem.update({
      where: { id },
      data: {
        deletedAt: null,
        subcategoryId: row.subcategory?.archivedAt ? null : row.subcategoryId,
      },
    });
    await this.audit.record({
      ...ctx,
      action: 'menu_item.restore',
      entityType: 'MenuItem',
      entityId: id,
    });
    return this.getItem(id);
  }

  // ============ helpers ============

  private loadItem(id: string): Promise<ItemRow> {
    return this.prisma.menuItem
      .findFirst({
        where: { id, deletedAt: null },
        include: ITEM_INCLUDE,
      })
      .then((r) => {
        if (!r) throw new NotFoundException('Menu item not found');
        return r;
      });
  }

  private assertPublishable(item: ItemRow): void {
    const reason = publishBlocker(item);
    if (reason) throw new BadRequestException(reason);
  }

  private async requireCategory(id: string) {
    const category = await this.prisma.menuCategory.findFirst({
      where: { id, deletedAt: null },
    });
    if (!category) throw new NotFoundException('Menu category not found');
    return category;
  }

  private async resolveGroup(groupId?: string, key?: string) {
    const group = groupId
      ? await this.prisma.menuGroupConfig.findUnique({ where: { id: groupId } })
      : key
        ? await this.prisma.menuGroupConfig.findUnique({
            where: { key: key.toUpperCase() },
          })
        : null;
    if (!group || group.archivedAt) {
      throw new BadRequestException('Choose an existing, active group.');
    }
    return group;
  }

  private async resolveDietary(id?: string | null, key?: string | null) {
    if (id === null || (id === undefined && key === null)) return null;
    if (!id && !key) return null;
    const option = id
      ? await this.prisma.dietaryOption.findUnique({ where: { id } })
      : await this.prisma.dietaryOption.findUnique({
          where: { key: String(key).toUpperCase() },
        });
    if (!option || option.archivedAt) {
      throw new BadRequestException('Unknown or archived dietary option.');
    }
    // "None" means no classification.
    return option.key === 'NONE' ? null : option;
  }

  private async assertSubcategory(
    subcategoryId: string | null | undefined,
    categoryId: string,
  ) {
    if (!subcategoryId) return;
    const sub = await this.prisma.menuSubcategory.findUnique({
      where: { id: subcategoryId },
    });
    if (!sub || sub.archivedAt || sub.categoryId !== categoryId) {
      throw new BadRequestException(
        'The subcategory does not belong to the selected category.',
      );
    }
  }

  private async assertAddOns(ids?: string[]): Promise<string[]> {
    const unique = [...new Set(ids ?? [])];
    if (unique.length === 0) return [];
    const found = await this.prisma.menuAddOn.count({
      where: { id: { in: unique }, archivedAt: null },
    });
    if (found !== unique.length) {
      throw new BadRequestException('One or more add-ons do not exist.');
    }
    return unique;
  }

  private async assertMediaExists(mediaId?: string | null): Promise<void> {
    if (!mediaId) return;
    const media = await this.prisma.media.findFirst({
      where: { id: mediaId, deletedAt: null },
      select: { id: true },
    });
    if (!media) throw new BadRequestException('Referenced media does not exist');
  }

  private async loadVariantGroups(
    input?: { groupId: string; valueIds?: string[] }[],
  ) {
    const list = input ?? [];
    const ids = list.map((g) => g.groupId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('A variant group can only be used once.');
    }
    if (ids.length === 0) return [];
    const groups = await this.prisma.menuVariantGroup.findMany({
      where: { id: { in: ids }, archivedAt: null },
      include: { values: { where: { archivedAt: null } } },
    });
    if (groups.length !== ids.length) {
      throw new BadRequestException('Unknown or archived variant group.');
    }
    return list.map((g, order) => {
      const group = groups.find((x) => x.id === g.groupId)!;
      const allowed = new Set(
        g.valueIds && g.valueIds.length > 0
          ? g.valueIds
          : group.values.map((v) => v.id),
      );
      for (const vid of allowed) {
        if (!group.values.some((v) => v.id === vid)) {
          throw new BadRequestException(
            `Value does not belong to variant group "${group.name}".`,
          );
        }
      }
      return { group, allowed, order, subset: g.valueIds ?? [] };
    });
  }

  /**
   * Validates every variant. With variant groups an item's variants are
   * "combinations": exactly one value from each group, never duplicated.
   * Without groups they are plain labelled variants with unique labels.
   */
  private async prepareVariants(
    vgroups: Awaited<ReturnType<MenuService['loadVariantGroups']>>,
    input?: VariantDto[],
  ): Promise<PreparedVariant[]> {
    const list = input ?? [];
    const seen = new Set<string>();
    const out: PreparedVariant[] = [];

    for (const [i, v] of list.entries()) {
      let label = v.label?.trim() ?? '';
      let valueIds: string[] = [];
      let comboKey = '';

      if (vgroups.length > 0) {
        valueIds = [...new Set(v.valueIds ?? [])];
        if (valueIds.length !== vgroups.length) {
          throw new BadRequestException(
            `Variant ${i + 1}: choose exactly one value from each variant group.`,
          );
        }
        const labels: string[] = [];
        for (const g of vgroups) {
          const match = g.group.values.filter(
            (val) => valueIds.includes(val.id) && g.allowed.has(val.id),
          );
          if (match.length !== 1) {
            throw new BadRequestException(
              `Variant ${i + 1}: invalid or missing "${g.group.name}" value.`,
            );
          }
          labels.push(match[0].label);
        }
        label = label || labels.join(' / ');
        comboKey = [...valueIds].sort().join('|');
      } else {
        if (!label) {
          throw new BadRequestException(`Variant ${i + 1} needs a label.`);
        }
        comboKey = '';
      }

      const dupKey = `${comboKey}::${vgroups.length > 0 ? '' : label.toLowerCase()}`;
      if (seen.has(dupKey)) {
        throw new BadRequestException(
          `Duplicate variant: "${label}" is listed more than once.`,
        );
      }
      seen.add(dupKey);

      if (v.price != null && v.price < 0) {
        throw new BadRequestException('Variant price cannot be negative.');
      }
      if (v.mediaId) await this.assertMediaExists(v.mediaId);

      out.push({
        id: v.id,
        label,
        price: v.price ?? null,
        mediaId: v.mediaId ?? null,
        isAvailable: v.isAvailable ?? true,
        isActive: v.isActive ?? true,
        sortOrder: v.sortOrder ?? i,
        comboKey,
        valueIds,
      });
    }
    return out;
  }

  private async writeRelations(
    tx: Prisma.TransactionClient,
    itemId: string,
    o: {
      vgroups?: { groupId: string; valueIds?: string[] }[];
      variants: PreparedVariant[];
      addOnIds: string[];
      replaceGroups: boolean;
      replaceVariants: boolean;
      replaceAddOns: boolean;
    },
  ) {
    if (o.replaceGroups) {
      await tx.menuItemVariantGroup.deleteMany({ where: { itemId } });
      if (o.vgroups?.length) {
        await tx.menuItemVariantGroup.createMany({
          data: o.vgroups.map((g, i) => ({
            itemId,
            groupId: g.groupId,
            valueIds: g.valueIds ?? [],
            sortOrder: i,
          })),
        });
      }
    }

    if (o.replaceVariants) {
      const keepIds = o.variants
        .map((v) => v.id)
        .filter((v): v is string => Boolean(v));
      await tx.menuItemVariant.deleteMany({
        where: { itemId, id: { notIn: keepIds } },
      });
      for (const v of o.variants) {
        const data = {
          label: v.label,
          price: v.price,
          mediaId: v.mediaId,
          isAvailable: v.isAvailable,
          isActive: v.isActive,
          sortOrder: v.sortOrder,
          comboKey: v.comboKey,
        };
        let variantId = v.id;
        if (variantId) {
          await tx.menuItemVariant.update({
            where: { id: variantId },
            data,
          });
          await tx.menuItemVariantOption.deleteMany({ where: { variantId } });
        } else {
          variantId = (await tx.menuItemVariant.create({ data: { ...data, itemId } }))
            .id;
        }
        if (v.valueIds.length) {
          await tx.menuItemVariantOption.createMany({
            data: v.valueIds.map((valueId) => ({ variantId: variantId!, valueId })),
          });
        }
      }
    }

    if (o.replaceAddOns) {
      await tx.menuItemAddOn.deleteMany({ where: { itemId } });
      if (o.addOnIds.length) {
        await tx.menuItemAddOn.createMany({
          data: o.addOnIds.map((addOnId, i) => ({
            itemId,
            addOnId,
            sortOrder: i,
          })),
        });
      }
    }
  }
}

function legacyGroup(key: string) {
  return (LEGACY_GROUPS as readonly string[]).includes(key)
    ? (key as (typeof LEGACY_GROUPS)[number])
    : null;
}

function legacyDietary(key: string) {
  return (LEGACY_DIETARY as readonly string[]).includes(key)
    ? (key as (typeof LEGACY_DIETARY)[number])
    : null;
}

/**
 * Why an item cannot be published/ordered yet, or null when it can.
 * Incomplete (pending review, unpriced) items are never publishable.
 */
export function publishBlocker(item: {
  reviewStatus: string;
  isActive: boolean;
  price: Prisma.Decimal | null;
  variants: { price: Prisma.Decimal | null; isActive: boolean }[];
}): string | null {
  if (item.reviewStatus === 'PENDING_REVIEW') {
    return 'Review and confirm this item’s price and dietary classification before publishing.';
  }
  if (!item.isActive) return 'Activate the item before publishing it.';
  const active = item.variants.filter((v) => v.isActive);
  if (active.some((v) => v.price == null)) {
    return 'Every active variant needs a price before publishing.';
  }
  if (item.price == null && active.length === 0) {
    return 'An item needs a price or at least one priced variant.';
  }
  return null;
}

function isPublishable(item: Parameters<typeof publishBlocker>[0]): boolean {
  return publishBlocker(item) === null;
}

// Decimal -> number for the API surface.
export function serializeItem(row: ItemRow) {
  return {
    ...row,
    price: row.price == null ? null : Number(row.price),
    variants: row.variants.map((v) => ({
      ...v,
      price: v.price == null ? null : Number(v.price),
      valueIds: v.options.map((o) => o.valueId),
    })),
    addOns: row.addOns.map((a) => ({
      ...a,
      addOn: {
        ...a.addOn,
        price: a.addOn.price == null ? null : Number(a.addOn.price),
      },
    })),
  };
}
