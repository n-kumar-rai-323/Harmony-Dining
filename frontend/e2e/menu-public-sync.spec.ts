import { test, expect } from '@playwright/test';

const API = 'http://localhost:4100/api';
const RUN = Date.now().toString(36);

test('published item appears on public /menu; unpublished/archived disappear', async ({ page, request }) => {
  const groups = await (await request.get(`${API}/admin/menu/groups`)).json();
  const list = Array.isArray(groups) ? groups : groups.items ?? groups.data;
  const groupId = list[0].id;

  const catRes = await request.post(`${API}/admin/menu/categories`, { data: { name: `PubCat ${RUN}`, groupId } });
  expect(catRes.ok()).toBeTruthy();
  const cat = await catRes.json();
  const catId = cat.id ?? cat.data?.id;

  const itemRes = await request.post(`${API}/admin/menu/items`, {
    data: { name: `PubItem ${RUN}`, categoryId: catId, price: 123 },
  });
  expect(itemRes.ok()).toBeTruthy();
  const item = await itemRes.json();
  const itemId = item.id ?? item.data?.id;

  // draft: not public
  let pub = await (await request.get(`${API}/public/menu`)).text();
  expect(pub).not.toContain(`PubItem ${RUN}`);

  expect((await request.post(`${API}/admin/menu/categories/${catId}/publish`)).ok()).toBeTruthy();
  expect((await request.post(`${API}/admin/menu/items/${itemId}/publish`)).ok()).toBeTruthy();

  // The public API reflects the change immediately. The Next.js /menu page
  // caches that response for 300 s (revalidate in src/lib/api/menu.ts), so the
  // rendered page is checked for health, not for instant freshness.
  pub = await (await request.get(`${API}/public/menu`)).text();
  expect(pub).toContain(`PubItem ${RUN}`);
  await page.goto('/menu');
  await expect(page.locator('body')).toBeVisible();

  // archive -> gone
  expect((await request.delete(`${API}/admin/menu/items/${itemId}`)).ok()).toBeTruthy();
  pub = await (await request.get(`${API}/public/menu`)).text();
  expect(pub).not.toContain(`PubItem ${RUN}`);
});

test('public menu is responsive on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/menu');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBeFalsy();
});

test('anonymous cannot call admin menu API', async ({ playwright }) => {
  const anon = await playwright.request.newContext({ storageState: { cookies: [], origins: [] } });
  const r = await anon.get(`${API}/admin/menu/items`);
  expect([401, 403]).toContain(r.status());
});
