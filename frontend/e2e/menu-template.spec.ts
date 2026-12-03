import { test, expect } from '@playwright/test';
import { login, openMenu } from './helpers';

test.describe('menu template + public sync', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await openMenu(page);
  });

  test('preview and apply Harmony template, idempotent re-apply', async ({ page }) => {
    await page.getByTestId('tab-config').click();
    await page.getByTestId('cfg-tab-templates').click();
    await page.getByTestId('tpl-preview-harmony-dining').click();
    await page.getByTestId('tpl-apply-harmony-dining').click();
    await page.getByTestId('tpl-confirm-apply').click();
    await expect(page.getByTestId('tpl-result')).toBeVisible();
    await page.screenshot({ path: 'e2e/out-template-applied.png' });

    // second apply creates nothing
    await page.reload();
    await page.getByTestId('tab-config').click();
    await page.getByTestId('cfg-tab-templates').click();
    await page.getByTestId('tpl-preview-harmony-dining').click();
    await page.getByTestId('tpl-apply-harmony-dining').click();
    await page.getByTestId('tpl-confirm-apply').click();
    await expect(page.getByTestId('tpl-result')).toBeVisible();
    await expect(page.getByTestId('tpl-result-created')).toContainText('0');
  });

  test('imported items appear, need review, persist after refresh', async ({ page }) => {
    await page.reload();
    await expect(page.getByTestId('tab-items')).toBeVisible();
    await page.getByTestId('tab-items').click();
    await page.screenshot({ path: 'e2e/out-items.png', fullPage: true });
    await page.reload();
    await expect(page.getByText(/needs review|pending/i).first()).toBeVisible();
  });

  test('public /menu renders without crashing', async ({ page }) => {
    await page.goto('/menu');
    await expect(page.locator('body')).toBeVisible();
    await page.screenshot({ path: 'e2e/out-public.png', fullPage: true });
  });
});
