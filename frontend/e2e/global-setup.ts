import { chromium, type FullConfig } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_PASSWORD } from './helpers';

// Log in once (the API throttles repeated sign-ins) and reuse the session.
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL!;
  const browser = await chromium.launch();
  const page = await browser.newPage({ baseURL });
  await page.goto('/admin/login');
  await page.locator('#admin-login-email').fill(ADMIN_EMAIL);
  await page.locator('#admin-login-password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/admin(?!\/login)/);
  await page.context().storageState({ path: 'e2e/.auth.json' });
  await browser.close();
}
