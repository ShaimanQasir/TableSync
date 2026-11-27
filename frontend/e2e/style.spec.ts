import { expect, test, type Page } from '@playwright/test';

const DARK = 'rgb(12, 11, 8)';
const IVORY = 'rgb(244, 239, 228)';
const body = (page: Page) => page.locator('body');

test.describe('shared style', () => {
  test('a new visitor gets the dark theme, even on a device set to light', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/login');
    await expect(page.locator('html')).toHaveClass(/(^|\s)dark(\s|$)/);
    await expect(body(page)).toHaveCSS('background-color', DARK);
  });

  test('a visitor who chose light earlier keeps it', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('theme', 'light'));
    await page.goto('/login');
    await expect(body(page)).toHaveCSS('background-color', IVORY);
  });

  test('the theme switch still changes between dark and light', async ({ page }) => {
    await page.goto('/scan');
    await expect(body(page)).toHaveCSS('background-color', DARK);
    await page.getByRole('button', { name: 'Toggle dark mode' }).click();
    await expect(body(page)).toHaveCSS('background-color', IVORY);
  });

  test('sign-in has the new fonts, square controls, the wordmark and the photo', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Sign in' })).toHaveCSS('border-radius', '0px');
    await expect(page.getByLabel('Email')).toHaveCSS('border-radius', '0px');
    await expect(body(page)).toHaveCSS('font-family', /Figtree/);
    await expect(page.getByText('Welcome back')).toHaveCSS('font-family', /Tenor/);
    const wordmark = page.getByRole('link', { name: 'TableSync' });
    await expect(wordmark).toBeVisible();
    await expect(wordmark.locator('svg')).toHaveCount(0);
    await expect(page.getByTestId('photo-backdrop').locator('img')).toHaveCount(1);
  });

  test('nothing scrolls sideways on a narrow phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of ['/login', '/scan', '/r/demo-cafe/t/DEMO-CLIFTON-T1']) {
      await page.goto(path);
      await expect(page.getByRole('link', { name: 'TableSync' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), path).toBe(true);
    }
  });
});
