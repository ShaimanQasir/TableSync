import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { signInThroughUi } from './helpers';

test.describe('manager pages', () => {
  // One sign-in for the whole group: logins are rate limited, and a real manager signs in once too.
  test.describe.configure({ mode: 'serial' });
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await signInThroughUi(page, 'manager');
  });
  test.afterAll(() => context.close());

  test('the menu board marks a dish sold out and puts it back', async () => {
    await page.goto('/staff/menu');
    const naan = page.getByRole('switch', { name: 'Garlic Naan available' });
    await expect(naan).toBeChecked();
    await naan.click();
    await expect(page.getByText('Sold out').first()).toBeVisible();
    await expect(naan).not.toBeChecked();
    await naan.click();
    await expect(naan).toBeChecked();
    await expect(page.getByText('Sold out')).toHaveCount(0);
  });

  test('table QR cards are generated for printing', async () => {
    await page.goto('/staff/tables');
    await expect(page.getByRole('heading', { name: 'Tables & QR codes' })).toBeVisible();
    await expect(page.locator('svg[role="img"], [data-slot="card"] svg').first()).toBeVisible();
    await expect(page.getByText(/Scan to order and pay/).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Print cards' })).toBeVisible();
  });

  test('reports show sales and best sellers', async () => {
    await page.goto('/staff/reports');
    await expect(page.getByText('Gross sales', { exact: true })).toBeVisible();
    await expect(page.getByText('Best sellers', { exact: true })).toBeVisible();
    await page.getByRole('tab', { name: 'Last 30 days' }).click();
    await expect(page.getByText('Sales by day')).toBeVisible();
  });

  test('the team page adds and removes a staff member, with the contract rules on the form', async () => {
    await page.goto('/staff/team');
    await expect(page.getByText('Demo Owner')).toBeVisible();
    await page.getByRole('button', { name: 'Add staff' }).click();
    await page.getByLabel('Password').fill('short');
    await page.getByRole('button', { name: 'Add to team' }).click();
    await expect(page.getByText(/at least 10 characters/i)).toBeVisible();

    const email = `e2e-${Date.now()}@democafe.test`;
    await page.getByLabel('Full name').fill('E2E Tester');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('E2eTester!2026');
    await page.getByRole('button', { name: 'Add to team' }).click();
    await expect(page.getByText(email)).toBeVisible();

    const card = page.locator('[data-slot="card"]').filter({ hasText: email });
    await card.getByRole('button', { name: 'Remove' }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).last().click();
    await expect(page.getByText(email)).toHaveCount(0);
  });

  test('the floor shows tables, and the branch switcher names the restaurant', async () => {
    await page.goto('/staff');
    await expect(page.getByRole('button', { name: /Demo Cafe · Clifton/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^T1 / }).first()).toBeVisible();
  });
});
