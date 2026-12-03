import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { AuditService, type AuditContext } from '../../audit/audit.service';
import { slugify, uniqueSlug } from '../../common/slug.util';
import { harmonyDiningTemplate } from './harmony-dining.template';
import { emptyTemplate, genericStarterTemplate } from './starter.templates';
import type {
  MenuTemplate,
  TemplateCategory,
  TemplateItem,
} from './template.types';

const TEMPLATES: MenuTemplate[] = [
  harmonyDiningTemplate,
  genericStarterTemplate,
  emptyTemplate,
];

export interface TemplateSummary {
  categories: number;
  subcategories: number;
  items: number;
  variantGroups: number;
  variants: number;
}

const zero = (): TemplateSummary => ({
  categories: 0,
  subcategories: 0,
  items: 0,
  variantGroups: 0,
  variants: 0,
});

const sourceKey = (t: MenuTemplate, kind: string, key: string) =>
  `${t.key}:${kind}:${key}`;

/** All template categories flattened to [category, subcategoryKey|null, item]. */
function* walkItems(
  t: MenuTemplate,
): Generator<[TemplateCategory, string | null, TemplateItem]> {
  for (const c of t.categories) {
    for (const i of c.items ?? []) yield [c, null, i];
    for (const s of c.subcategories ?? []) {
      for (const i of s.items) yield [c, s.key, i];
    }
  }
}

@Injectable()
export class MenuTemplateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list() {
    return TEMPLATES.map((t) => ({
      key: t.key,
      version: t.version,
      name: t.name,
      description: t.description,
      tenantSpecific: t.tenantSpecific,
      counts: this.totals(t),
    }));
  }

  private find(key: string): MenuTemplate {
    const t = TEMPLATES.find((x) => x.key === key);
    if (!t) throw new NotFoundException('Unknown menu template');
    return t;
  }

  private totals(t: MenuTemplate): TemplateSummary {
    const s = zero();
    s.categories = t.categories.length;
    s.subcategories = t.categories.reduce(
      (n, c) => n + (c.subcategories?.length ?? 0),
      0,
    );
    s.variantGroups = t.variantGroups.length;
    for (const [, , item] of walkItems(t)) {
      s.items += 1;
      s.variants += this.combos(t, item).length;
    }
    return s;
  }

  /** Every combination of the item's variant-group values (cartesian product). */
  private combos(t: MenuTemplate, item: TemplateItem): string[][] {
    const groups = (item.variantGroups ?? []).map((g) => {
      const def = t.variantGroups.find((x) => x.key === g.group);
      if (!def) throw new BadRequestException(`Template group ${g.group} missing`);
      return (g.values ?? def.values).map((label) => ({ group: g.group, label }));
    });
    if (groups.length === 0) return [];
    return groups.reduce<{ group: string; label: string }[][]>(
      (acc, vals) => acc.flatMap((a) => vals.map((v) => [...a, v])),
      [[]],
    ).map((combo) => combo.map((c) => c.label));
  }

  /** What applying the template would do, without writing anything. */
  async preview(key: string) {
    const t = this.find(key);
    const existingCats = await this.prisma.menuCategory.findMany({
      where: { deletedAt: null },
      select: { name: true, sourceKey: true },
    });
    const existingItems = await this.prisma.menuItem.findMany({
      select: { sourceKey: true },
      where: { sourceKey: { startsWith: `${t.key}:` } },
    });
    const haveItem = new Set(existingItems.map((i) => i.sourceKey));
    const haveCat = new Set(
      existingCats.flatMap((c) => [c.sourceKey, c.name.toLowerCase()]),
    );
    const total = this.totals(t);
    let newItems = 0;
    const items: { category: string; subcategory: string | null; name: string; variants: number; exists: boolean }[] = [];
    for (const [c, subKey, item] of walkItems(t)) {
      const exists = haveItem.has(sourceKey(t, 'item', item.key));
      if (!exists) newItems += 1;
      const sub = subKey ? c.subcategories!.find((s) => s.key === subKey)! : null;
      items.push({
        category: c.name,
        subcategory: sub?.name ?? null,
        name: item.name,
        variants: this.combos(t, item).length,
        exists,
      });
    }
    return {
      template: { key: t.key, version: t.version, name: t.name, description: t.description },
      totals: total,
      newItems,
      existingItems: total.items - newItems,
      categoriesAlreadyPresent: t.categories.filter(
        (c) =>
          haveCat.has(sourceKey(t, 'category', c.key)) ||
          haveCat.has(c.name.toLowerCase()),
      ).length,
      corrections: t.corrections ?? [],
      reviewNotes: t.reviewNotes ?? [],
      notes: [
        'Existing records are never modified or overwritten.',
        'Imported items are DRAFT and need a reviewed price (and dietary label) before they can be published.',
      ],
      items,
    };
  }

  async apply(key: string, version: number | undefined, ctx: AuditContext) {
    const t = this.find(key);
    if (version !== undefined && version !== t.version) {
      throw new BadRequestException(
        `Template version changed (previewed ${version}, current ${t.version}). Preview again.`,
      );
    }
    const created = zero();
    const skipped = zero();

    await this.prisma.$transaction(
      async (tx) => {
        const groupIds = new Map<string, string>(); // groupKey -> id
        const ensureGroup = async (groupKey: string) => {
          if (groupIds.has(groupKey)) return groupIds.get(groupKey)!;
          let g = await tx.menuGroupConfig.findUnique({ where: { key: groupKey } });
          if (!g) {
            g = await tx.menuGroupConfig.create({
              data: {
                key: groupKey,
                name: groupKey.charAt(0) + groupKey.slice(1).toLowerCase(),
                sourceKey: sourceKey(t, 'group', groupKey),
              },
            });
          }
          groupIds.set(groupKey, g.id);
          return g.id;
        };

        // --- variant groups & values (add missing, never rewrite) ---
        const vgIds = new Map<string, { id: string; values: Map<string, string> }>();
        for (const [gi, def] of t.variantGroups.entries()) {
          const sk = sourceKey(t, 'vgroup', def.key);
          let g = await tx.menuVariantGroup.findFirst({
            where: {
              OR: [
                { sourceKey: sk },
                { name: { equals: def.name, mode: 'insensitive' }, archivedAt: null },
              ],
            },
            include: { values: true },
          });
          if (g) {
            skipped.variantGroups += 1;
          } else {
            g = await tx.menuVariantGroup.create({
              data: {
                key: await this.freeKey(tx, def.name),
                name: def.name,
                sortOrder: gi,
                sourceKey: sk,
              },
              include: { values: true },
            });
            created.variantGroups += 1;
          }
          const values = new Map<string, string>();
          for (const v of g.values) values.set(v.label.toLowerCase(), v.id);
          for (const [vi, label] of def.values.entries()) {
            if (!values.has(label.toLowerCase())) {
              const nv = await tx.menuVariantValue.create({
                data: { groupId: g.id, label, sortOrder: vi },
              });
              values.set(label.toLowerCase(), nv.id);
            }
          }
          vgIds.set(def.key, { id: g.id, values });
        }

        // --- categories / subcategories / items ---
        for (const [ci, c] of t.categories.entries()) {
          const groupId = await ensureGroup(c.groupKey);
          const csk = sourceKey(t, 'category', c.key);
          let cat = await tx.menuCategory.findFirst({
            where: {
              deletedAt: null,
              OR: [{ sourceKey: csk }, { name: { equals: c.name, mode: 'insensitive' } }],
            },
          });
          if (cat) {
            skipped.categories += 1;
          } else {
            cat = await tx.menuCategory.create({
              data: {
                name: c.name,
                slug: await uniqueSlug(c.name, (s) =>
                  tx.menuCategory.findUnique({ where: { slug: s } }).then(Boolean),
                ),
                groupId,
                group: ['FOOD', 'BEVERAGES', 'BAR'].includes(c.groupKey)
                  ? (c.groupKey as 'FOOD' | 'BEVERAGES' | 'BAR')
                  : null,
                sortOrder: ci,
                sourceKey: csk,
              },
            });
            created.categories += 1;
          }
          const categoryId = cat.id;

          const subIds = new Map<string, string>();
          for (const [si, s] of (c.subcategories ?? []).entries()) {
            const ssk = sourceKey(t, 'subcategory', s.key);
            let sub = await tx.menuSubcategory.findFirst({
              where: {
                categoryId,
                OR: [{ sourceKey: ssk }, { name: { equals: s.name, mode: 'insensitive' } }],
              },
            });
            if (sub) {
              skipped.subcategories += 1;
            } else {
              sub = await tx.menuSubcategory.create({
                data: {
                  categoryId,
                  name: s.name,
                  slug: await uniqueSlug(s.name, (x) =>
                    tx.menuSubcategory
                      .findFirst({ where: { categoryId, slug: x } })
                      .then(Boolean),
                  ),
                  sortOrder: si,
                  isSuggested: s.suggested ?? false,
                  sourceKey: ssk,
                },
              });
              created.subcategories += 1;
            }
            subIds.set(s.key, sub.id);
          }

          const entries: [string | null, TemplateItem][] = [
            ...(c.items ?? []).map((i): [string | null, TemplateItem] => [null, i]),
            ...(c.subcategories ?? []).flatMap((s) =>
              s.items.map((i): [string | null, TemplateItem] => [s.key, i]),
            ),
          ];
          for (const [ii, [subKey, item]] of entries.entries()) {
            const isk = sourceKey(t, 'item', item.key);
            const exists = await tx.menuItem.findFirst({
              where: {
                OR: [
                  { sourceKey: isk },
                  { categoryId, name: { equals: item.name, mode: 'insensitive' } },
                ],
              },
              select: { id: true },
            });
            if (exists) {
              skipped.items += 1;
              continue;
            }
            const row = await tx.menuItem.create({
              data: {
                categoryId,
                subcategoryId: subKey ? (subIds.get(subKey) ?? null) : null,
                name: item.name,
                slug: await uniqueSlug(item.name, (x) =>
                  tx.menuItem.findFirst({ where: { categoryId, slug: x } }).then(Boolean),
                ),
                sortOrder: ii,
                status: 'DRAFT',
                reviewStatus: 'PENDING_REVIEW',
                sourceKey: isk,
              },
            });
            created.items += 1;

            const defs = item.variantGroups ?? [];
            if (defs.length === 0) continue;
            const resolved = defs.map((d) => {
              const vg = vgIds.get(d.group)!;
              const tdef = t.variantGroups.find((x) => x.key === d.group)!;
              const labels = d.values ?? tdef.values;
              return {
                groupId: vg.id,
                valueIds: labels.map((l) => vg.values.get(l.toLowerCase())!),
              };
            });
            await tx.menuItemVariantGroup.createMany({
              data: resolved.map((r, i) => ({
                itemId: row.id,
                groupId: r.groupId,
                valueIds: d_subset(defs[i], r.valueIds, t, vgIds),
                sortOrder: i,
              })),
            });
            // Combinations are created unpriced; they stay pending until reviewed.
            let order = 0;
            const product = resolved.reduce<string[][]>(
              (acc, r) => acc.flatMap((a) => r.valueIds.map((v) => [...a, v])),
              [[]],
            );
            for (const ids of product) {
              const labels = await this.labelsFor(tx, ids);
              const v = await tx.menuItemVariant.create({
                data: {
                  itemId: row.id,
                  label: labels.join(' / '),
                  price: null,
                  sortOrder: order++,
                  comboKey: [...ids].sort().join('|'),
                },
              });
              await tx.menuItemVariantOption.createMany({
                data: ids.map((valueId) => ({ variantId: v.id, valueId })),
              });
              created.variants += 1;
            }
          }
        }

        await tx.menuTemplateApplication.create({
          data: {
            templateKey: t.key,
            version: t.version,
            appliedById: ctx.actorId ?? null,
            summary: { created, skipped } as unknown as Prisma.InputJsonValue,
          },
        });
      },
      { timeout: 120_000, maxWait: 10_000 },
    );

    await this.audit.record({
      ...ctx,
      action: 'menu_template.apply',
      entityType: 'MenuTemplate',
      entityId: t.key,
      after: { version: t.version, created, skipped },
    });
    return { template: t.key, version: t.version, created, skipped };
  }

  history() {
    return this.prisma.menuTemplateApplication.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  private async labelsFor(tx: Prisma.TransactionClient, valueIds: string[]) {
    const rows = await tx.menuVariantValue.findMany({
      where: { id: { in: valueIds } },
    });
    return valueIds.map((id) => rows.find((r) => r.id === id)!.label);
  }

  private async freeKey(tx: Prisma.TransactionClient, name: string) {
    const root = slugify(name).replace(/-/g, '_').toUpperCase() || 'GROUP';
    let k = root;
    let n = 1;
    while (await tx.menuVariantGroup.findUnique({ where: { key: k } })) {
      n += 1;
      k = `${root}_${n}`;
    }
    return k;
  }
}

/** Store a subset only when the item restricts the group's values. */
function d_subset(
  d: { group: string; values?: string[] },
  resolvedIds: string[],
  t: MenuTemplate,
  vgIds: Map<string, { id: string; values: Map<string, string> }>,
): string[] {
  const def = t.variantGroups.find((x) => x.key === d.group)!;
  if (!d.values || d.values.length === def.values.length) return [];
  void vgIds;
  return resolvedIds;
}
