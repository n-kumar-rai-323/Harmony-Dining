import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Logger as PinoLogger } from 'nestjs-pino';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { PasswordService } from '../src/auth/password.service';
import type { AppConfig } from '../src/config/configuration';

const OWNER = 'e2e.menucfg.owner@harmony.test';
const MANAGER = 'e2e.menucfg.manager@harmony.test';
const STAFF = 'e2e.menucfg.staff@harmony.test';
const PW = 'E2ePassw0rd!!';
const TAG = 'E2ECFG';

describe('Menu configuration (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner = '';
  let manager = '';
  let staff = '';

  const http = () => request(app.getHttpServer());
  const as = (cookie: string) => ({
    get: (u: string) => http().get(u).set('Cookie', cookie),
    post: (u: string, b?: object) => http().post(u).set('Cookie', cookie).send(b ?? {}),
    patch: (u: string, b?: object) => http().patch(u).set('Cookie', cookie).send(b ?? {}),
    del: (u: string) => http().delete(u).set('Cookie', cookie),
  });

  async function login(email: string) {
    const res = await http().post('/api/auth/login').send({ email, password: PW }).expect(200);
    const c = res.headers['set-cookie'] as unknown as string[];
    return c.map((x) => x.split(';')[0]).join('; ');
  }

  async function cleanup() {
    // Order matters: FKs are RESTRICT.
    const items = await prisma.menuItem.findMany({
      where: {
        OR: [
          { name: { startsWith: TAG } },
          { sourceKey: { startsWith: 'harmony-dining:' } },
          { sourceKey: { startsWith: 'restaurant-starter:' } },
        ],
      },
      select: { id: true },
    });
    await prisma.menuItem.deleteMany({ where: { id: { in: items.map((i) => i.id) } } });
    await prisma.menuSubcategory.deleteMany({
      where: { OR: [{ name: { startsWith: TAG } }, { sourceKey: { startsWith: 'harmony-dining:' } }] },
    });
    await prisma.menuCategory.deleteMany({
      where: {
        OR: [
          { name: { startsWith: TAG } },
          { sourceKey: { startsWith: 'harmony-dining:' } },
          { sourceKey: { startsWith: 'restaurant-starter:' } },
        ],
      },
    });
    const vgs = await prisma.menuVariantGroup.findMany({
      where: { OR: [{ name: { startsWith: TAG } }, { sourceKey: { startsWith: 'harmony-dining:' } }] },
      select: { id: true },
    });
    await prisma.menuVariantValue.deleteMany({ where: { groupId: { in: vgs.map((g) => g.id) } } });
    await prisma.menuVariantGroup.deleteMany({ where: { id: { in: vgs.map((g) => g.id) } } });
    await prisma.menuAddOn.deleteMany({ where: { name: { startsWith: TAG } } });
    await prisma.dietaryOption.deleteMany({ where: { name: { startsWith: TAG } } });
    await prisma.menuGroupConfig.deleteMany({ where: { name: { startsWith: TAG } } });
    await prisma.menuTemplateApplication.deleteMany({
      where: { templateKey: { in: ['harmony-dining', 'restaurant-starter', 'empty'] } },
    });
  }

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bufferLogs: true });
    app.useLogger(app.get(PinoLogger));
    const config = app.get(ConfigService<AppConfig, true>);
    app.setGlobalPrefix('api');
    app.use(cookieParser(config.get('session', { infer: true }).secret));
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
    const passwords = app.get(PasswordService);
    for (const [email, role] of [[OWNER, 'SUPER_ADMIN'], [MANAGER, 'MANAGER'], [STAFF, 'STAFF']] as const) {
      await prisma.session.deleteMany({ where: { admin: { email } } });
      await prisma.adminUser.deleteMany({ where: { email } });
      await prisma.adminUser.create({
        data: { email, name: `E2E ${role}`, role, passwordHash: await passwords.hash(PW) },
      });
    }
    await cleanup();
    owner = await login(OWNER);
    manager = await login(MANAGER);
    staff = await login(STAFF);
  });

  afterAll(async () => {
    await cleanup();
    for (const email of [OWNER, MANAGER, STAFF]) {
      await prisma.session.deleteMany({ where: { admin: { email } } });
      await prisma.adminUser.deleteMany({ where: { email } });
    }
    await app.close();
  });

  // ---------------- defaults ----------------

  it('ships default groups and dietary options (editable, not hardcoded)', async () => {
    const groups = await as(owner).get('/api/admin/menu/groups').expect(200);
    expect(groups.body.map((g: { key: string }) => g.key)).toEqual(
      expect.arrayContaining(['FOOD', 'BEVERAGES', 'BAR']),
    );
    const diet = await as(owner).get('/api/admin/menu/dietary').expect(200);
    expect(diet.body.map((d: { key: string }) => d.key)).toEqual(
      expect.arrayContaining(['NONE', 'VEG', 'NON_VEG', 'EGG', 'VEGAN', 'JAIN']),
    );
  });

  // ---------------- groups / dietary CRUD (5 records each) ----------------

  const groupIds: string[] = [];
  it('creates, edits, reorders and archives 5 groups; rejects duplicates', async () => {
    for (let i = 1; i <= 5; i++) {
      const r = await as(owner)
        .post('/api/admin/menu/groups', { name: `${TAG} Group ${i}`, description: `d${i}`, color: '#112233' })
        .expect(201);
      groupIds.push(r.body.id);
    }
    await as(owner).post('/api/admin/menu/groups', { name: `${TAG} group 1` }).expect(409);
    const upd = await as(owner)
      .patch(`/api/admin/menu/groups/${groupIds[0]}`, { name: `${TAG} Group One`, color: '#abcdef' })
      .expect(200);
    expect(upd.body.name).toBe(`${TAG} Group One`);
    await as(owner).patch(`/api/admin/menu/groups/${groupIds[0]}`, { color: 'red' }).expect(400);
    await as(owner)
      .post('/api/admin/menu/groups/reorder', {
        items: groupIds.map((id, i) => ({ id, sortOrder: 50 - i })),
      })
      .expect(200);
    await as(owner).del(`/api/admin/menu/groups/${groupIds[4]}`).expect(200);
    const list = await as(owner).get('/api/admin/menu/groups').expect(200);
    expect(list.body.find((g: { id: string }) => g.id === groupIds[4])).toBeUndefined();
    await as(owner).post(`/api/admin/menu/groups/${groupIds[4]}/restore`).expect(200);
  });

  const dietIds: string[] = [];
  it('creates, edits and archives 5 custom dietary options', async () => {
    const names = ['Halal', 'Gluten free', 'Keto', 'Dairy free', 'Nut free'];
    for (const n of names) {
      const r = await as(owner)
        .post('/api/admin/menu/dietary', { name: `${TAG} ${n}`, color: '#00aa00', icon: 'leaf' })
        .expect(201);
      dietIds.push(r.body.id);
    }
    await as(owner).patch(`/api/admin/menu/dietary/${dietIds[0]}`, { description: 'edited', isActive: false }).expect(200);
    await as(owner).del(`/api/admin/menu/dietary/${dietIds[4]}`).expect(200);
  });

  // ---------------- categories / subcategories ----------------

  const catIds: string[] = [];
  const subIds: string[] = [];
  it('creates 5 categories under a custom group, with optional subcategories', async () => {
    for (let i = 1; i <= 5; i++) {
      const r = await as(owner)
        .post('/api/admin/menu/categories', { name: `${TAG} Cat ${i}`, groupId: groupIds[0] })
        .expect(201);
      expect(r.body.groupId).toBe(groupIds[0]);
      catIds.push(r.body.id);
    }
    // legacy `group` key still works
    const legacy = await as(owner)
      .post('/api/admin/menu/categories', { name: `${TAG} Legacy`, group: 'BAR' })
      .expect(201);
    catIds.push(legacy.body.id);
    await as(owner).post('/api/admin/menu/categories', { name: `${TAG} NoGroup` }).expect(400);

    for (let i = 1; i <= 5; i++) {
      const r = await as(owner)
        .post('/api/admin/menu/subcategories', { categoryId: catIds[0], name: `${TAG} Sub ${i}` })
        .expect(201);
      subIds.push(r.body.id);
    }
    await as(owner)
      .post('/api/admin/menu/subcategories', { categoryId: catIds[0], name: `${TAG} sub 1` })
      .expect(409);
    // same name allowed under another category
    await as(owner)
      .post('/api/admin/menu/subcategories', { categoryId: catIds[1], name: `${TAG} Sub 1` })
      .expect(201);
  });

  it('keeps subcategories optional and validates parent relationships', async () => {
    const direct = await as(owner)
      .post('/api/admin/menu/items', { categoryId: catIds[1], name: `${TAG} Direct` })
      .expect(201);
    expect(direct.body.subcategoryId).toBeNull();
    // a subcategory of catIds[0] cannot be used on an item in catIds[2]
    await as(owner)
      .post('/api/admin/menu/items', { categoryId: catIds[2], name: `${TAG} Mismatch`, subcategoryId: subIds[0] })
      .expect(400);
    const ok = await as(owner)
      .post('/api/admin/menu/items', { categoryId: catIds[0], name: `${TAG} InSub`, subcategoryId: subIds[0] })
      .expect(201);
    expect(ok.body.subcategory.id).toBe(subIds[0]);
    // moving the item to another category clears its subcategory
    const moved = await as(owner)
      .patch(`/api/admin/menu/items/${ok.body.id}`, { categoryId: catIds[2] })
      .expect(200);
    expect(moved.body.subcategoryId).toBeNull();
  });

  it('refuses to archive configuration that is still referenced', async () => {
    await as(owner).post('/api/admin/menu/items', { categoryId: catIds[0], name: `${TAG} Ref`, subcategoryId: subIds[1] }).expect(201);
    await as(owner).del(`/api/admin/menu/subcategories/${subIds[1]}`).expect(409);
    await as(owner).del(`/api/admin/menu/groups/${groupIds[0]}`).expect(409); // has categories
    const v = await as(owner)
      .post('/api/admin/menu/items', { categoryId: catIds[3], name: `${TAG} Diet`, dietaryId: dietIds[1] })
      .expect(201);
    expect(v.body.dietaryOption.id).toBe(dietIds[1]);
    await as(owner).del(`/api/admin/menu/dietary/${dietIds[1]}`).expect(409);
  });

  // ---------------- variants ----------------

  const vgIds: string[] = [];
  const valueIds: Record<string, string> = {};
  it('creates 5 reusable variant groups with values', async () => {
    const defs: [string, string[]][] = [
      ['Filling', ['Vegetable', 'Chicken']],
      ['Style', ['Steam', 'Fried', 'Jhol']],
      ['Size', ['Half', 'Full']],
      ['Crust', ['Thin', 'Thick']],
      ['Heat', ['Mild', 'Hot']],
    ];
    for (const [name, vals] of defs) {
      const r = await as(owner)
        .post('/api/admin/menu/variant-groups', { name: `${TAG} ${name}`, values: vals.map((label) => ({ label })) })
        .expect(201);
      vgIds.push(r.body.id);
      for (const v of r.body.values) valueIds[`${name}:${v.label}`] = v.id;
    }
    await as(owner)
      .post('/api/admin/menu/variant-groups', { name: `${TAG} Dup`, values: [{ label: 'A' }, { label: 'a' }] })
      .expect(400);
  });

  it('validates combinations: one value per group, no duplicates, own prices', async () => {
    const groups = [{ groupId: vgIds[0] }, { groupId: vgIds[1] }];
    const v = (a: string, b: string, price: number | null) => ({
      valueIds: [valueIds[`Filling:${a}`], valueIds[`Style:${b}`]],
      price,
    });
    const created = await as(owner)
      .post('/api/admin/menu/items', {
        categoryId: catIds[4],
        name: `${TAG} Momo`,
        variantGroups: groups,
        variants: [v('Vegetable', 'Steam', 150), v('Vegetable', 'Fried', 170), v('Chicken', 'Steam', 200), v('Chicken', 'Jhol', 230), v('Chicken', 'Fried', 220)],
      })
      .expect(201);
    expect(created.body.variants).toHaveLength(5);
    expect(created.body.variants[0].label).toBe('Vegetable / Steam');
    expect(created.body.variants.map((x: { price: number }) => x.price)).toEqual([150, 170, 200, 230, 220]);

    // duplicate combination
    await as(owner).post('/api/admin/menu/items', {
      categoryId: catIds[4], name: `${TAG} DupCombo`, variantGroups: groups,
      variants: [v('Vegetable', 'Steam', 1), v('Vegetable', 'Steam', 2)],
    }).expect(400);
    // missing a group's value
    await as(owner).post('/api/admin/menu/items', {
      categoryId: catIds[4], name: `${TAG} Partial`, variantGroups: groups,
      variants: [{ valueIds: [valueIds['Filling:Vegetable']], price: 1 }],
    }).expect(400);
    // value from a group the item does not use
    await as(owner).post('/api/admin/menu/items', {
      categoryId: catIds[4], name: `${TAG} Foreign`, variantGroups: groups,
      variants: [{ valueIds: [valueIds['Filling:Vegetable'], valueIds['Size:Half']], price: 1 }],
    }).expect(400);
    // plain labelled variants: duplicate labels rejected
    await as(owner).post('/api/admin/menu/items', {
      categoryId: catIds[4], name: `${TAG} Labels`, variants: [{ label: 'S', price: 1 }, { label: 's', price: 2 }],
    }).expect(400);

    // restricted value subset
    const subset = await as(owner).post('/api/admin/menu/items', {
      categoryId: catIds[4], name: `${TAG} Subset`,
      variantGroups: [{ groupId: vgIds[2], valueIds: [valueIds['Size:Half']] }],
      variants: [{ valueIds: [valueIds['Size:Full']], price: 5 }],
    });
    expect(subset.status).toBe(400);

    // variant group in use cannot be archived; used value cannot be removed
    await as(owner).del(`/api/admin/menu/variant-groups/${vgIds[0]}`).expect(409);
    await as(owner)
      .patch(`/api/admin/menu/variant-groups/${vgIds[0]}`, { values: [{ label: 'Vegetable' }] })
      .expect(409);

    // editing a variant price / availability
    const first = created.body.variants[0];
    const edited = await as(owner)
      .patch(`/api/admin/menu/items/${created.body.id}`, {
        variants: created.body.variants.map((x: { id: string; valueIds: string[]; price: number }) =>
          x.id === first.id ? { id: x.id, valueIds: x.valueIds, price: 155, isAvailable: false } : { id: x.id, valueIds: x.valueIds, price: x.price },
        ),
      })
      .expect(200);
    const changed = edited.body.variants.find((x: { id: string }) => x.id === first.id);
    expect(changed.price).toBe(155);
    expect(changed.isAvailable).toBe(false);
  });

  it('creates add-ons, attaches them and blocks archiving while used', async () => {
    const ids: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const r = await as(owner).post('/api/admin/menu/add-ons', { name: `${TAG} Addon ${i}`, price: i * 10 }).expect(201);
      ids.push(r.body.id);
    }
    const item = await as(owner)
      .post('/api/admin/menu/items', { categoryId: catIds[4], name: `${TAG} WithAddon`, addOnIds: [ids[0], ids[1]], allergens: ['gluten'], spiceLevel: 3, prepTimeMinutes: 15 })
      .expect(201);
    expect(item.body.addOns).toHaveLength(2);
    expect(item.body.allergens).toEqual(['gluten']);
    expect(item.body.spiceLevel).toBe(3);
    await as(owner).del(`/api/admin/menu/add-ons/${ids[0]}`).expect(409);
    await as(owner).del(`/api/admin/menu/add-ons/${ids[4]}`).expect(200);
    await as(owner).post(`/api/admin/menu/items`, { categoryId: catIds[4], name: `${TAG} BadSpice`, spiceLevel: 9 }).expect(400);
  });

  // ---------------- items: 5 records, publish gate, archive/restore, bulk ----------------

  it('manages 5 items: publish gate, availability, ordering, archive and restore', async () => {
    const ids: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const r = await as(owner)
        .post('/api/admin/menu/items', { categoryId: catIds[2], name: `${TAG} Dish ${i}`, price: 100 * i, dietary: i % 2 ? 'VEG' : 'NON_VEG' })
        .expect(201);
      ids.push(r.body.id);
    }
    const bulk = await as(owner).post('/api/admin/menu/items/bulk', { ids, action: 'publish' }).expect(200);
    expect(bulk.body.updated).toHaveLength(5);

    await as(owner).post(`/api/admin/menu/categories/${catIds[2]}/publish`).expect(200);
    const pub = await http().get('/api/public/menu').expect(200);
    const cat = pub.body.categories.find((c: { id: string }) => c.id === catIds[2]);
    expect(cat.items.map((i: { name: string }) => i.name)).toEqual(expect.arrayContaining([`${TAG} Dish 1`]));
    expect(pub.body.groups.map((g: { key: string }) => g.key)).toContain(cat.group);
    expect(cat.items[0].dietary).toBeDefined();

    await as(owner).patch(`/api/admin/menu/items/${ids[0]}`, { isAvailable: false }).expect(200);
    await as(owner).post('/api/admin/menu/items/reorder', { items: ids.map((id, i) => ({ id, sortOrder: 10 - i })) }).expect(200);

    await as(owner).del(`/api/admin/menu/items/${ids[1]}`).expect(200);
    const after = await http().get('/api/public/menu').expect(200);
    const afterCat = after.body.categories.find((c: { id: string }) => c.id === catIds[2]);
    expect(afterCat.items.find((i: { id: string }) => i.id === ids[1])).toBeUndefined();
    await as(owner).post(`/api/admin/menu/items/${ids[1]}/restore`).expect(200);

    // an unpublished (draft) category hides everything
    await as(owner).post(`/api/admin/menu/categories/${catIds[2]}/unpublish`).expect(200);
    const hidden = await http().get('/api/public/menu').expect(200);
    expect(hidden.body.categories.find((c: { id: string }) => c.id === catIds[2])).toBeUndefined();
  });

  it('archives a category with its items and restores them together', async () => {
    const c = await as(owner).post('/api/admin/menu/categories', { name: `${TAG} Temp`, groupId: groupIds[1] }).expect(201);
    const s = await as(owner).post('/api/admin/menu/subcategories', { categoryId: c.body.id, name: `${TAG} TempSub` }).expect(201);
    const i = await as(owner).post('/api/admin/menu/items', { categoryId: c.body.id, name: `${TAG} TempItem`, subcategoryId: s.body.id, price: 5 }).expect(201);
    await as(owner).del(`/api/admin/menu/categories/${c.body.id}`).expect(200);
    await as(owner).get(`/api/admin/menu/items/${i.body.id}`).expect(404);
    await as(owner).post(`/api/admin/menu/categories/${c.body.id}/restore`).expect(200);
    const back = await as(owner).get(`/api/admin/menu/items/${i.body.id}`).expect(200);
    expect(back.body.subcategoryId).toBe(s.body.id);
  });

  // ---------------- templates ----------------

  it('previews the Harmony template without writing anything', async () => {
    const before = await prisma.menuItem.count({ where: { sourceKey: { startsWith: 'harmony-dining:' } } });
    const p = await as(owner).get('/api/admin/menu/templates/harmony-dining/preview').expect(200);
    expect(p.body.totals.categories).toBe(14);
    expect(p.body.totals.items).toBe(100);
    expect(p.body.newItems).toBe(p.body.totals.items);
    expect(await prisma.menuItem.count({ where: { sourceKey: { startsWith: 'harmony-dining:' } } })).toBe(before);
    await as(owner).get('/api/admin/menu/templates/nope/preview').expect(404);
  });

  let applied: { created: { items: number; variants: number; categories: number } };
  it('applies the Harmony template; imported items are draft, unpriced and pending review', async () => {
    const r = await as(owner).post('/api/admin/menu/templates/harmony-dining/apply', { version: 1 }).expect(200);
    applied = r.body;
    expect(r.body.created.categories).toBe(14);
    expect(r.body.created.items).toBe(100);

    const items = await prisma.menuItem.findMany({
      where: { sourceKey: { startsWith: 'harmony-dining:item:' } },
      include: { variants: true },
    });
    expect(items).toHaveLength(r.body.created.items);
    for (const it of items) {
      expect(it.status).toBe('DRAFT');
      expect(it.reviewStatus).toBe('PENDING_REVIEW');
      expect(it.price).toBeNull();
      expect(it.dietaryId).toBeNull();
      expect(it.mediaId).toBeNull();
      for (const v of it.variants) expect(v.price).toBeNull();
    }
    const momo = items.find((i) => i.name === 'Momo')!;
    expect(momo.variants).toHaveLength(10); // 2 fillings x 5 styles
    const cats = await prisma.menuCategory.findMany({ where: { sourceKey: { startsWith: 'harmony-dining:' } } });
    expect(cats.map((c) => c.name)).toEqual(expect.arrayContaining(['Appetizers', 'Desserts', 'Pasand Ki Dal']));
    // suggested subcategories are flagged
    const salads = await prisma.menuSubcategory.findFirst({ where: { sourceKey: 'harmony-dining:subcategory:salads' } });
    expect(salads?.isSuggested).toBe(true);
  });

  it('is idempotent: applying again creates nothing and overwrites nothing', async () => {
    // customise some imported data first
    const cat = await prisma.menuCategory.findFirstOrThrow({ where: { sourceKey: 'harmony-dining:category:desserts' } });
    await as(owner).patch(`/api/admin/menu/categories/${cat.id}`, { name: `${TAG} Sweet Things` }).expect(200);
    const item = await prisma.menuItem.findFirstOrThrow({ where: { sourceKey: 'harmony-dining:item:gulab-jamun' } });
    await as(owner).patch(`/api/admin/menu/items/${item.id}`, { price: 175, confirmReview: true, dietary: 'VEG' }).expect(200);

    const counts = async () => ({
      items: await prisma.menuItem.count(),
      cats: await prisma.menuCategory.count(),
      subs: await prisma.menuSubcategory.count(),
      groups: await prisma.menuVariantGroup.count(),
      variants: await prisma.menuItemVariant.count(),
    });
    const before = await counts();
    const again = await as(owner).post('/api/admin/menu/templates/harmony-dining/apply', {}).expect(200);
    expect(again.body.created).toEqual({ categories: 0, subcategories: 0, items: 0, variantGroups: 0, variants: 0 });
    expect(await counts()).toEqual(before);

    const kept = await prisma.menuCategory.findUniqueOrThrow({ where: { id: cat.id } });
    expect(kept.name).toBe(`${TAG} Sweet Things`); // not renamed back, not duplicated
    const keptItem = await prisma.menuItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(Number(keptItem.price)).toBe(175);

    // archived-by-user items are not resurrected
    await as(owner).del(`/api/admin/menu/items/${item.id}`).expect(200);
    await as(owner).post('/api/admin/menu/templates/harmony-dining/apply', {}).expect(200);
    expect((await prisma.menuItem.findUniqueOrThrow({ where: { id: item.id } })).deletedAt).not.toBeNull();
    await as(owner).post(`/api/admin/menu/items/${item.id}/restore`).expect(200);
  });

  it('refuses to publish pending-review items until a person confirms them', async () => {
    const item = await prisma.menuItem.findFirstOrThrow({ where: { sourceKey: 'harmony-dining:item:greek-salad' } });
    const blocked = await as(owner).post(`/api/admin/menu/items/${item.id}/publish`).expect(400);
    expect(JSON.stringify(blocked.body)).toMatch(/review/i);
    // setting a price alone does not confirm it
    await as(owner).patch(`/api/admin/menu/items/${item.id}`, { price: 450 }).expect(200);
    await as(owner).post(`/api/admin/menu/items/${item.id}/publish`).expect(400);
    await as(owner).patch(`/api/admin/menu/items/${item.id}`, { confirmReview: true }).expect(200);
    await as(owner).post(`/api/admin/menu/items/${item.id}/publish`).expect(200);

    // an item with unpriced combinations stays blocked even once confirmed
    const momo = await prisma.menuItem.findFirstOrThrow({ where: { sourceKey: 'harmony-dining:item:momo' } });
    await as(owner).patch(`/api/admin/menu/items/${momo.id}`, { confirmReview: true }).expect(200);
    await as(owner).post(`/api/admin/menu/items/${momo.id}/publish`).expect(400);
    const bulk = await as(owner).post('/api/admin/menu/items/bulk', { ids: [momo.id], action: 'publish' }).expect(200);
    expect(bulk.body.failed).toHaveLength(1);
  });

  it('applies the generic starter and the empty template without Harmony data', async () => {
    const e = await as(owner).post('/api/admin/menu/templates/empty/apply', {}).expect(200);
    expect(e.body.created.items + e.body.created.categories).toBe(0);
    const s = await as(owner).post('/api/admin/menu/templates/restaurant-starter/apply', {}).expect(200);
    expect(s.body.created.items).toBe(0);
    expect(s.body.created.categories + s.body.skipped.categories).toBe(4);
    const list = await as(owner).get('/api/admin/menu/templates').expect(200);
    expect(list.body.find((t: { key: string }) => t.key === 'harmony-dining').tenantSpecific).toBe(true);
    expect(list.body.find((t: { key: string }) => t.key === 'restaurant-starter').tenantSpecific).toBe(false);
    // version mismatch is refused
    await as(owner).post('/api/admin/menu/templates/harmony-dining/apply', { version: 99 }).expect(400);
    void applied;
  });

  // ---------------- permissions & audit ----------------

  it('enforces role permissions on configuration', async () => {
    await as(staff).get('/api/admin/menu/groups').expect(200);
    await as(staff).post('/api/admin/menu/groups', { name: `${TAG} Nope` }).expect(403);
    await as(staff).post('/api/admin/menu/variant-groups', { name: `${TAG} Nope` }).expect(403);
    await as(manager).post('/api/admin/menu/add-ons', { name: `${TAG} MgrAddon` }).expect(201);
    await as(manager).del(`/api/admin/menu/groups/${groupIds[3]}`).expect(403); // archive = menu.delete
    await as(manager).post('/api/admin/menu/templates/harmony-dining/apply', {}).expect(403);
    await as(staff).get('/api/admin/menu/templates/harmony-dining/preview').expect(200);
    await http().get('/api/admin/menu/groups').expect(401);
  });

  it('writes audit rows for configuration changes', async () => {
    const actions = ['menu_group.create', 'variant_group.create', 'menu_template.apply', 'menu_item.bulk_publish'];
    for (const action of actions) {
      expect(await prisma.auditLog.count({ where: { action } })).toBeGreaterThan(0);
    }
  });
});
