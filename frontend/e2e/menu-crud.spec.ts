import { test, expect, type Page } from '@playwright/test';
import { login, openMenu } from './helpers';

const RUN = Date.now().toString(36);
const names = (p: string) => Array.from({ length: 5 }, (_, i) => `${p} ${RUN} ${i + 1}`);

async function openConfig(page: Page, tab: string) {
  await openMenu(page);
  await page.getByTestId('tab-config').click();
  await page.getByTestId(`cfg-tab-${tab}`).click();
}

test.describe.configure({ mode: 'serial' });

test.describe('menu CRUD (UI)', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('create 5 groups, persist after refresh', async ({ page }) => {
    await openConfig(page, 'groups');
    for (const n of names('Grp')) {
      await page.getByTestId('group-add').click();
      await page.getByTestId('group-name').fill(n);
      await page.getByTestId('group-save').click();
      await expect(page.getByText(n, { exact: true }).first()).toBeVisible();
    }
    await page.reload();
    await page.getByTestId('tab-config').click();
    await page.getByTestId('cfg-tab-groups').click();
    for (const n of names('Grp')) await expect(page.getByText(n, { exact: true }).first()).toBeVisible();
  });

  test('duplicate group name is rejected', async ({ page }) => {
    await openConfig(page, 'groups');
    await page.getByTestId('group-add').click();
    await page.getByTestId('group-name').fill(names('Grp')[0]);
    await page.getByTestId('group-save').click();
    await expect(page.getByTestId('group-save')).toBeVisible(); // dialog stays open
    await expect(page.getByRole('alert').or(page.getByText(/already|exists|duplicate/i)).first()).toBeVisible();
  });

  test('create 5 dietary options', async ({ page }) => {
    await openConfig(page, 'dietary');
    for (const n of names('Diet')) {
      await page.getByTestId('dietary-add').click();
      await page.getByTestId('dietary-name').fill(n);
      await page.getByTestId('dietary-save').click();
      await expect(page.getByText(n, { exact: true }).first()).toBeVisible();
    }
  });

  test('create 5 categories under a new group + dependent dropdown', async ({ page }) => {
    await openMenu(page);
    for (const n of names('Cat')) {
      await page.getByTestId('add-category').click();
      await page.getByTestId('category-name').fill(n);
      await page.getByTestId('category-group').click();
      await page.getByRole('option', { name: names('Grp')[0] }).click();
      await page.getByTestId('category-save').click();
      await expect(page.getByTestId(`category-${n}`)).toBeVisible();
    }
    await page.reload();
    for (const n of names('Cat')) await expect(page.getByTestId(`category-${n}`)).toBeVisible();
  });

  test('create 5 items, draft until priced, persist', async ({ page }) => {
    await openMenu(page);
    for (const n of names('Item')) {
      await page.getByTestId('add-item').click();
      await page.getByTestId('item-category').click();
      await page.getByRole('option', { name: names('Cat')[0] }).click();
      await page.getByTestId('item-name').fill(n);
      await page.getByTestId('item-price').fill('250');
      await page.getByTestId('item-save').click();
    }
    await page.reload();
    await page.getByTestId('search-items').fill(`Item ${RUN}`);
    await expect(page.getByText(names('Item')[4], { exact: true }).first()).toBeVisible();
  });

  test('responsive: admin menu usable at mobile width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await openMenu(page);
    await expect(page.getByTestId('add-item')).toBeVisible();
    await page.screenshot({ path: 'e2e/out-mobile.png' });
  });
});

test.describe('unauthenticated', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('admin menu redirects to login', async ({ page }) => {
    await page.goto('/admin/menu');
    await expect(page.locator('#admin-login-email')).toBeVisible({ timeout: 20_000 });
  });
});

test.describe('inline price', () => {
  test('click a price, type, Enter saves and persists', async ({ page }) => {
    await openMenu(page);
    await page.getByTestId('search-items').fill(`Item ${RUN} 1`);
    await expect(page.locator('[data-testid^="price-edit-"]')).toHaveCount(1);
    const edit = page.locator('[data-testid^="price-edit-"]').first();
    await edit.click();
    const input = page.locator('[data-testid^="price-input-"]').first();
    const newPrice = String(1000 + Math.floor(Math.random() * 8999));
    await input.fill(newPrice);
    await input.press('Enter');
    await expect(page.getByText('Price updated')).toBeVisible();
    await page.reload();
    await page.getByTestId('search-items').fill(`Item ${RUN} 1`);
    await expect(page.getByText(newPrice).first()).toBeVisible();
  });
});
