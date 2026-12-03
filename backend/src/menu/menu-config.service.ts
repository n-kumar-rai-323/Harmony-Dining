import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { AuditService, type AuditContext } from '../audit/audit.service';
import { slugify, uniqueSlug } from '../common/slug.util';
import type {
  CreateAddOnDto,
  CreateDietaryDto,
  CreateGroupDto,
  CreateSubcategoryDto,
  CreateVariantGroupDto,
  ReorderDto,
  UpdateAddOnDto,
  UpdateDietaryDto,
  UpdateGroupDto,
  UpdateSubcategoryDto,
  UpdateVariantGroupDto,
  VariantValueDto,
} from './dto';

const keyOf = (name: string) =>
  slugify(name).replace(/-/g, '_').toUpperCase() || 'ITEM';

/** Configuration entities: groups, dietary options, subcategories, variants, add-ons. */
@Injectable()
export class MenuConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private log(
    ctx: AuditContext,
    action: string,
    entityType: string,
    entityId: string,
    before?: unknown,
    after?: unknown,
  ) {
    return this.audit.record({
      ...ctx,
      action,
      entityType,
      entityId,
      before,
      after,
    });
  }

  private async uniqueKey(
    name: string,
    exists: (k: string) => Promise<boolean>,
  ) {
    const root = keyOf(name);
    let k = root;
    let n = 1;
    while (await exists(k)) {
      n += 1;
      k = `${root}_${n}`;
    }
    return k;
  }

  // ================= GROUPS =================

  listGroups(includeArchived = false) {
    return this.prisma.menuGroupConfig.findMany({
      where: includeArchived ? {} : { archivedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { categories: { where: { deletedAt: null } } } },
      },
    });
  }

  async createGroup(dto: CreateGroupDto, ctx: AuditContext) {
    await this.assertUniqueName(
      () =>
        this.prisma.menuGroupConfig.findFirst({
          where: { name: { equals: dto.name.trim(), mode: 'insensitive' }, archivedAt: null },
        }),
      'A group with this name already exists.',
    );
    const key = await this.uniqueKey(dto.name, (k) =>
      this.prisma.menuGroupConfig.findUnique({ where: { key: k } }).then(Boolean),
    );
    const created = await this.prisma.menuGroupConfig.create({
      data: {
        key,
        name: dto.name.trim(),
        description: dto.description ?? null,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
        sortOrder: dto.sortOrder ?? (await this.nextOrder('menuGroupConfig')),
        isActive: dto.isActive ?? true,
      },
    });
    await this.log(ctx, 'menu_group.create', 'MenuGroup', created.id, null, created);
    return created;
  }

  async updateGroup(id: string, dto: UpdateGroupDto, ctx: AuditContext) {
    const before = await this.prisma.menuGroupConfig.findUnique({ where: { id } });
    if (!before || before.archivedAt) throw new NotFoundException('Group not found');
    if (dto.name && dto.name.trim().toLowerCase() !== before.name.toLowerCase()) {
      await this.assertUniqueName(
        () =>
          this.prisma.menuGroupConfig.findFirst({
            where: {
              id: { not: id },
              name: { equals: dto.name!.trim(), mode: 'insensitive' },
              archivedAt: null,
            },
          }),
        'A group with this name already exists.',
      );
    }
    const updated = await this.prisma.menuGroupConfig.update({
      where: { id },
      data: { ...dto, name: dto.name?.trim() },
    });
    await this.log(ctx, 'menu_group.update', 'MenuGroup', id, before, updated);
    return updated;
  }

  async archiveGroup(id: string, ctx: AuditContext) {
    const row = await this.prisma.menuGroupConfig.findUnique({ where: { id } });
    if (!row || row.archivedAt) throw new NotFoundException('Group not found');
    const inUse = await this.prisma.menuCategory.count({
      where: { groupId: id, deletedAt: null },
    });
    if (inUse > 0) {
      throw new ConflictException(
        `This group still has ${inUse} categor${inUse === 1 ? 'y' : 'ies'}. Move or archive them first.`,
      );
    }
    const updated = await this.prisma.menuGroupConfig.update({
      where: { id },
      data: { archivedAt: new Date(), isActive: false },
    });
    await this.log(ctx, 'menu_group.archive', 'MenuGroup', id);
    return updated;
  }

  async restoreGroup(id: string, ctx: AuditContext) {
    const updated = await this.prisma.menuGroupConfig.update({
      where: { id },
      data: { archivedAt: null, isActive: true },
    });
    await this.log(ctx, 'menu_group.restore', 'MenuGroup', id);
    return updated;
  }

  async reorderGroups(dto: ReorderDto, ctx: AuditContext) {
    await this.prisma.$transaction(
      dto.items.map((e) =>
        this.prisma.menuGroupConfig.update({
          where: { id: e.id },
          data: { sortOrder: e.sortOrder },
        }),
      ),
    );
    await this.log(ctx, 'menu_group.reorder', 'MenuGroup', 'bulk', null, dto.items);
  }

  // ================= DIETARY =================

  listDietary(includeArchived = false) {
    return this.prisma.dietaryOption.findMany({
      where: includeArchived ? {} : { archivedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { items: { where: { deletedAt: null } } } },
      },
    });
  }

  async createDietary(dto: CreateDietaryDto, ctx: AuditContext) {
    await this.assertUniqueName(
      () =>
        this.prisma.dietaryOption.findFirst({
          where: { name: { equals: dto.name.trim(), mode: 'insensitive' }, archivedAt: null },
        }),
      'A dietary option with this name already exists.',
    );
    const key = await this.uniqueKey(dto.name, (k) =>
      this.prisma.dietaryOption.findUnique({ where: { key: k } }).then(Boolean),
    );
    const created = await this.prisma.dietaryOption.create({
      data: {
        key,
        name: dto.name.trim(),
        description: dto.description ?? null,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
        sortOrder: dto.sortOrder ?? (await this.nextOrder('dietaryOption')),
        isActive: dto.isActive ?? true,
      },
    });
    await this.log(ctx, 'dietary.create', 'DietaryOption', created.id, null, created);
    return created;
  }

  async updateDietary(id: string, dto: UpdateDietaryDto, ctx: AuditContext) {
    const before = await this.prisma.dietaryOption.findUnique({ where: { id } });
    if (!before || before.archivedAt) throw new NotFoundException('Dietary option not found');
    if (dto.name && dto.name.trim().toLowerCase() !== before.name.toLowerCase()) {
      await this.assertUniqueName(
        () =>
          this.prisma.dietaryOption.findFirst({
            where: {
              id: { not: id },
              name: { equals: dto.name!.trim(), mode: 'insensitive' },
              archivedAt: null,
            },
          }),
        'A dietary option with this name already exists.',
      );
    }
    const updated = await this.prisma.dietaryOption.update({
      where: { id },
      data: { ...dto, name: dto.name?.trim() },
    });
    await this.log(ctx, 'dietary.update', 'DietaryOption', id, before, updated);
    return updated;
  }

  async archiveDietary(id: string, ctx: AuditContext) {
    const row = await this.prisma.dietaryOption.findUnique({ where: { id } });
    if (!row || row.archivedAt) throw new NotFoundException('Dietary option not found');
    const inUse = await this.prisma.menuItem.count({
      where: { dietaryId: id, deletedAt: null },
    });
    if (inUse > 0) {
      throw new ConflictException(
        `${inUse} menu item${inUse === 1 ? ' uses' : 's use'} this option. Change them first.`,
      );
    }
    const updated = await this.prisma.dietaryOption.update({
      where: { id },
      data: { archivedAt: new Date(), isActive: false },
    });
    await this.log(ctx, 'dietary.archive', 'DietaryOption', id);
    return updated;
  }

  async restoreDietary(id: string, ctx: AuditContext) {
    const updated = await this.prisma.dietaryOption.update({
      where: { id },
      data: { archivedAt: null, isActive: true },
    });
    await this.log(ctx, 'dietary.restore', 'DietaryOption', id);
    return updated;
  }

  async reorderDietary(dto: ReorderDto, ctx: AuditContext) {
    await this.prisma.$transaction(
      dto.items.map((e) =>
        this.prisma.dietaryOption.update({
          where: { id: e.id },
          data: { sortOrder: e.sortOrder },
        }),
      ),
    );
    await this.log(ctx, 'dietary.reorder', 'DietaryOption', 'bulk', null, dto.items);
  }

  // ================= SUBCATEGORIES =================

  listSubcategories(categoryId?: string, includeArchived = false) {
    return this.prisma.menuSubcategory.findMany({
      where: {
        ...(categoryId ? { categoryId } : {}),
        ...(includeArchived ? {} : { archivedAt: null }),
      },
      orderBy: [{ categoryId: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { items: { where: { deletedAt: null } } } },
      },
    });
  }

  async createSubcategory(dto: CreateSubcategoryDto, ctx: AuditContext) {
    const category = await this.prisma.menuCategory.findFirst({
      where: { id: dto.categoryId, deletedAt: null },
    });
    if (!category) throw new NotFoundException('Menu category not found');
    const dup = await this.prisma.menuSubcategory.findFirst({
      where: {
        categoryId: dto.categoryId,
        archivedAt: null,
        name: { equals: dto.name.trim(), mode: 'insensitive' },
      },
    });
    if (dup) {
      throw new ConflictException('This category already has a subcategory with that name.');
    }
    const slug = await uniqueSlug(dto.name, (s) =>
      this.prisma.menuSubcategory
        .findFirst({ where: { categoryId: dto.categoryId, slug: s } })
        .then(Boolean),
    );
    const created = await this.prisma.menuSubcategory.create({
      data: {
        categoryId: dto.categoryId,
        name: dto.name.trim(),
        slug,
        description: dto.description ?? null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
    await this.log(ctx, 'menu_subcategory.create', 'MenuSubcategory', created.id, null, created);
    return created;
  }

  async updateSubcategory(id: string, dto: UpdateSubcategoryDto, ctx: AuditContext) {
    const before = await this.prisma.menuSubcategory.findUnique({ where: { id } });
    if (!before || before.archivedAt) throw new NotFoundException('Subcategory not found');
    const categoryId = dto.categoryId ?? before.categoryId;
    if (categoryId !== before.categoryId) {
      const cat = await this.prisma.menuCategory.findFirst({
        where: { id: categoryId, deletedAt: null },
      });
      if (!cat) throw new NotFoundException('Menu category not found');
      const items = await this.prisma.menuItem.count({
        where: { subcategoryId: id, deletedAt: null },
      });
      if (items > 0) {
        throw new ConflictException(
          'Move or re-assign the items in this subcategory before changing its category.',
        );
      }
    }
    const name = dto.name?.trim() ?? before.name;
    if (name.toLowerCase() !== before.name.toLowerCase() || categoryId !== before.categoryId) {
      const dup = await this.prisma.menuSubcategory.findFirst({
        where: {
          id: { not: id },
          categoryId,
          archivedAt: null,
          name: { equals: name, mode: 'insensitive' },
        },
      });
      if (dup) {
        throw new ConflictException('This category already has a subcategory with that name.');
      }
    }
    const slug =
      name !== before.name || categoryId !== before.categoryId
        ? await uniqueSlug(name, (s) =>
            this.prisma.menuSubcategory
              .findFirst({ where: { categoryId, slug: s, id: { not: id } } })
              .then(Boolean),
          )
        : undefined;
    const updated = await this.prisma.menuSubcategory.update({
      where: { id },
      data: {
        categoryId,
        name,
        slug,
        description: dto.description,
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      },
    });
    await this.log(ctx, 'menu_subcategory.update', 'MenuSubcategory', id, before, updated);
    return updated;
  }

  async archiveSubcategory(id: string, ctx: AuditContext) {
    const row = await this.prisma.menuSubcategory.findUnique({ where: { id } });
    if (!row || row.archivedAt) throw new NotFoundException('Subcategory not found');
    const inUse = await this.prisma.menuItem.count({
      where: { subcategoryId: id, deletedAt: null },
    });
    if (inUse > 0) {
      throw new ConflictException(
        `${inUse} menu item${inUse === 1 ? ' is' : 's are'} in this subcategory. Move them first.`,
      );
    }
    const updated = await this.prisma.menuSubcategory.update({
      where: { id },
      data: { archivedAt: new Date(), isActive: false },
    });
    await this.log(ctx, 'menu_subcategory.archive', 'MenuSubcategory', id);
    return updated;
  }

  async restoreSubcategory(id: string, ctx: AuditContext) {
    const row = await this.prisma.menuSubcategory.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!row) throw new NotFoundException('Subcategory not found');
    if (row.category.deletedAt) {
      throw new ConflictException('Restore the parent category first.');
    }
    const updated = await this.prisma.menuSubcategory.update({
      where: { id },
      data: { archivedAt: null, isActive: true },
    });
    await this.log(ctx, 'menu_subcategory.restore', 'MenuSubcategory', id);
    return updated;
  }

  async reorderSubcategories(dto: ReorderDto, ctx: AuditContext) {
    await this.prisma.$transaction(
      dto.items.map((e) =>
        this.prisma.menuSubcategory.update({
          where: { id: e.id },
          data: { sortOrder: e.sortOrder },
        }),
      ),
    );
    await this.log(ctx, 'menu_subcategory.reorder', 'MenuSubcategory', 'bulk', null, dto.items);
  }

  // ================= VARIANT GROUPS =================

  listVariantGroups(includeArchived = false) {
    return this.prisma.menuVariantGroup.findMany({
      where: includeArchived ? {} : { archivedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        values: {
          where: includeArchived ? {} : { archivedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
        _count: { select: { items: true } },
      },
    });
  }

  async createVariantGroup(dto: CreateVariantGroupDto, ctx: AuditContext) {
    await this.assertUniqueName(
      () =>
        this.prisma.menuVariantGroup.findFirst({
          where: { name: { equals: dto.name.trim(), mode: 'insensitive' }, archivedAt: null },
        }),
      'A variant group with this name already exists.',
    );
    this.assertValuesUnique(dto.values ?? []);
    const key = await this.uniqueKey(dto.name, (k) =>
      this.prisma.menuVariantGroup.findUnique({ where: { key: k } }).then(Boolean),
    );
    const created = await this.prisma.menuVariantGroup.create({
      data: {
        key,
        name: dto.name.trim(),
        description: dto.description ?? null,
        sortOrder: dto.sortOrder ?? (await this.nextOrder('menuVariantGroup')),
        values: {
          create: (dto.values ?? []).map((v, i) => ({
            label: v.label.trim(),
            sortOrder: v.sortOrder ?? i,
            isActive: v.isActive ?? true,
          })),
        },
      },
      include: { values: true },
    });
    await this.log(ctx, 'variant_group.create', 'MenuVariantGroup', created.id, null, created);
    return created;
  }

  async updateVariantGroup(id: string, dto: UpdateVariantGroupDto, ctx: AuditContext) {
    const before = await this.prisma.menuVariantGroup.findUnique({
      where: { id },
      include: { values: true },
    });
    if (!before || before.archivedAt) throw new NotFoundException('Variant group not found');
    if (dto.name && dto.name.trim().toLowerCase() !== before.name.toLowerCase()) {
      await this.assertUniqueName(
        () =>
          this.prisma.menuVariantGroup.findFirst({
            where: {
              id: { not: id },
              name: { equals: dto.name!.trim(), mode: 'insensitive' },
              archivedAt: null,
            },
          }),
        'A variant group with this name already exists.',
      );
    }
    if (dto.values) this.assertValuesUnique(dto.values);

    await this.prisma.$transaction(async (tx) => {
      await tx.menuVariantGroup.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          description: dto.description,
          sortOrder: dto.sortOrder,
          isActive: dto.isActive,
        },
      });
      if (dto.values) await this.syncValues(tx, id, before.values, dto.values);
    });
    const updated = await this.prisma.menuVariantGroup.findUniqueOrThrow({
      where: { id },
      include: { values: { where: { archivedAt: null }, orderBy: { sortOrder: 'asc' } } },
    });
    await this.log(ctx, 'variant_group.update', 'MenuVariantGroup', id, before, updated);
    return updated;
  }

  private async syncValues(
    tx: Prisma.TransactionClient,
    groupId: string,
    existing: { id: string; label: string; archivedAt: Date | null }[],
    incoming: VariantValueDto[],
  ) {
    const keep = new Set<string>();
    for (const [i, v] of incoming.entries()) {
      const label = v.label.trim();
      const match =
        (v.id && existing.find((e) => e.id === v.id)) ||
        existing.find((e) => e.label.toLowerCase() === label.toLowerCase());
      if (match) {
        keep.add(match.id);
        await tx.menuVariantValue.update({
          where: { id: match.id },
          data: {
            label,
            sortOrder: v.sortOrder ?? i,
            isActive: v.isActive ?? true,
            archivedAt: null,
          },
        });
      } else {
        const created = await tx.menuVariantValue.create({
          data: { groupId, label, sortOrder: v.sortOrder ?? i, isActive: v.isActive ?? true },
        });
        keep.add(created.id);
      }
    }
    // Values left out are archived; refused if a priced variant still uses them.
    for (const e of existing) {
      if (keep.has(e.id) || e.archivedAt) continue;
      const used = await tx.menuItemVariantOption.count({ where: { valueId: e.id } });
      if (used > 0) {
        throw new ConflictException(
          `"${e.label}" is used by ${used} item variant${used === 1 ? '' : 's'} and cannot be removed.`,
        );
      }
      await tx.menuVariantValue.update({
        where: { id: e.id },
        data: { archivedAt: new Date(), isActive: false },
      });
    }
  }

  async archiveVariantGroup(id: string, ctx: AuditContext) {
    const row = await this.prisma.menuVariantGroup.findUnique({ where: { id } });
    if (!row || row.archivedAt) throw new NotFoundException('Variant group not found');
    const inUse = await this.prisma.menuItemVariantGroup.count({
      where: { groupId: id, item: { deletedAt: null } },
    });
    if (inUse > 0) {
      throw new ConflictException(
        `${inUse} menu item${inUse === 1 ? ' uses' : 's use'} this variant group. Remove it from them first.`,
      );
    }
    const updated = await this.prisma.menuVariantGroup.update({
      where: { id },
      data: { archivedAt: new Date(), isActive: false },
    });
    await this.log(ctx, 'variant_group.archive', 'MenuVariantGroup', id);
    return updated;
  }

  async restoreVariantGroup(id: string, ctx: AuditContext) {
    const updated = await this.prisma.menuVariantGroup.update({
      where: { id },
      data: { archivedAt: null, isActive: true },
    });
    await this.log(ctx, 'variant_group.restore', 'MenuVariantGroup', id);
    return updated;
  }

  // ================= ADD-ONS =================

  listAddOns(includeArchived = false) {
    return this.prisma.menuAddOn.findMany({
      where: includeArchived ? {} : { archivedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async createAddOn(dto: CreateAddOnDto, ctx: AuditContext) {
    const dup = await this.prisma.menuAddOn.findFirst({
      where: { name: { equals: dto.name.trim(), mode: 'insensitive' } },
    });
    if (dup) throw new ConflictException('An add-on with this name already exists.');
    const created = await this.prisma.menuAddOn.create({
      data: {
        name: dto.name.trim(),
        price: dto.price ?? null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
    await this.log(ctx, 'add_on.create', 'MenuAddOn', created.id, null, created);
    return created;
  }

  async updateAddOn(id: string, dto: UpdateAddOnDto, ctx: AuditContext) {
    const before = await this.prisma.menuAddOn.findUnique({ where: { id } });
    if (!before || before.archivedAt) throw new NotFoundException('Add-on not found');
    if (dto.name && dto.name.trim().toLowerCase() !== before.name.toLowerCase()) {
      const dup = await this.prisma.menuAddOn.findFirst({
        where: { id: { not: id }, name: { equals: dto.name.trim(), mode: 'insensitive' } },
      });
      if (dup) throw new ConflictException('An add-on with this name already exists.');
    }
    const updated = await this.prisma.menuAddOn.update({
      where: { id },
      data: { ...dto, name: dto.name?.trim() },
    });
    await this.log(ctx, 'add_on.update', 'MenuAddOn', id, before, updated);
    return updated;
  }

  async archiveAddOn(id: string, ctx: AuditContext) {
    const row = await this.prisma.menuAddOn.findUnique({ where: { id } });
    if (!row || row.archivedAt) throw new NotFoundException('Add-on not found');
    const inUse = await this.prisma.menuItemAddOn.count({
      where: { addOnId: id, item: { deletedAt: null } },
    });
    if (inUse > 0) {
      throw new ConflictException(
        `${inUse} menu item${inUse === 1 ? ' uses' : 's use'} this add-on. Remove it from them first.`,
      );
    }
    const updated = await this.prisma.menuAddOn.update({
      where: { id },
      data: { archivedAt: new Date(), isActive: false },
    });
    await this.log(ctx, 'add_on.archive', 'MenuAddOn', id);
    return updated;
  }

  async restoreAddOn(id: string, ctx: AuditContext) {
    const updated = await this.prisma.menuAddOn.update({
      where: { id },
      data: { archivedAt: null, isActive: true },
    });
    await this.log(ctx, 'add_on.restore', 'MenuAddOn', id);
    return updated;
  }

  // ================= helpers =================

  private assertValuesUnique(values: VariantValueDto[]) {
    const seen = new Set<string>();
    for (const v of values) {
      const k = v.label.trim().toLowerCase();
      if (seen.has(k)) {
        throw new BadRequestException(`Duplicate value "${v.label}".`);
      }
      seen.add(k);
    }
  }

  private async assertUniqueName(
    find: () => Promise<unknown>,
    message: string,
  ) {
    if (await find()) throw new ConflictException(message);
  }

  private async nextOrder(
    model: 'menuGroupConfig' | 'dietaryOption' | 'menuVariantGroup',
  ): Promise<number> {
    const agg = await (
      this.prisma[model] as unknown as {
        aggregate: (a: unknown) => Promise<{ _max: { sortOrder: number | null } }>;
      }
    ).aggregate({ _max: { sortOrder: true } });
    return (agg._max.sortOrder ?? -1) + 1;
  }
}
