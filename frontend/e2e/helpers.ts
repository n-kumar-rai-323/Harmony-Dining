import { expect, type Page } from '@playwright/test';

export const ADMIN_EMAIL = process.env.E2E_EMAIL ?? 'owner@harmonydining.example';
export const ADMIN_PASSWORD = process.env.E2E_PASSWORD ?? 'HarmonyAdmin2026';

export async function login(_page: Page) {
  // session comes from global-setup (storageState)
}

export async function loginInteractive(page: Page) {
  await page.goto('/admin/login');
  await page.locator('#admin-login-email').fill(ADMIN_EMAIL);
  await page.locator('#admin-login-password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/admin(?!\/login)/);
}

export async function openMenu(page: Page) {
  await page.goto('/admin/menu');
  await expect(page.getByTestId('tab-items')).toBeVisible();
}
