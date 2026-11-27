import { expect, test } from '@playwright/test';
import { fillLogin, signInThroughUi } from './helpers';

test.describe('staff sign-in, navigation and route guards', () => {
  test('a signed-out visitor is sent to the login page and brought back after signing in', async ({ page }) => {
    await page.goto('/staff/orders');
    await expect(page).toHaveURL(/\/login\?next=%2Fstaff%2Forders/);
    await fillLogin(page, 'waiter');
    await expect(page).toHaveURL(/\/staff\/orders$/);
    await expect(page.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
  });

  test('wrong credentials show a toast and keep the user on the login page', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('nobody@democafe.test');
    await page.getByLabel('Password').fill('not-the-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('The email or password is incorrect')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('the form shows the contract rules before anything is sent', async ({ page }) => {
    await page.goto('/login');
    let sent = 0;
    page.on('request', (r) => { if (r.url().includes('/v1/auth/login')) sent++; });
    await page.getByLabel('Email').fill('not-an-email');
    await page.getByLabel('Password').fill('short');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText(/valid email address/i)).toBeVisible();
    expect(sent).toBe(0);
  });

  test('a waiter sees waiter pages only, and the proxy turns away the rest', async ({ page }) => {
    await signInThroughUi(page, 'waiter');
    await expect(page).toHaveURL(/\/staff$/);
    const nav = page.getByRole('complementary');
    for (const item of ['Floor', 'Orders', 'Kitchen', 'Service requests', 'Menu']) await expect(nav.getByRole('link', { name: item, exact: true })).toBeVisible();
    for (const item of ['Reports', 'Team', 'Tables & QR']) await expect(nav.getByRole('link', { name: item })).toHaveCount(0);
    await page.goto('/staff/reports');
    await expect(page).toHaveURL(/\/staff$/);
  });

  test('kitchen staff land on the kitchen display and cannot open the floor', async ({ page }) => {
    await signInThroughUi(page, 'kitchen');
    await expect(page).toHaveURL(/\/staff\/kitchen$/);
    await page.goto('/staff');
    await expect(page).toHaveURL(/\/staff\/kitchen$/);
  });

  test('the session survives a reload, and signing out closes every staff page', async ({ page }) => {
    await signInThroughUi(page, 'manager');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Floor' })).toBeVisible();
    await page.getByRole('button', { name: /Demo Manager/ }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/staff/team');
    await expect(page).toHaveURL(/\/login\?next=/);
  });

  test('a signed-in manager is redirected away from the login page', async ({ page }) => {
    await signInThroughUi(page, 'manager');
    await page.goto('/login');
    await expect(page).toHaveURL(/\/staff$/);
  });
});

test.describe('guest route guard', () => {
  test('the guest pages need a scanned table', async ({ page }) => {
    await page.goto('/guest/menu');
    await expect(page).toHaveURL(/\/$/);
  });
});
