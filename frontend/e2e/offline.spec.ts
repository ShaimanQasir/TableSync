import { expect, test, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { joinAsGuest } from './guest-helpers';
import { api, BACKEND, createLiveTable, signInThroughUi, tokenFor } from './helpers';

/**
 * Offline mode, the way it happens in a restaurant: the phone loses its connection after the menu was opened once.
 * Playwright's offline switch cuts the page and its service worker off the network, like airplane mode.
 */

type Order = { id: string; items: { dishName: string; unitPriceMinor: number }[] };

/** Waits until the offline worker controls the page and has saved the screens, and (for guests) the menu data is saved too. */
async function offlineReady(page: Page, paths: string[], { menuSaved = paths.some((p) => p.startsWith('/guest')) } = {}): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(async ({ wanted, menu }) => {
          if (!navigator.serviceWorker.controller) return false;
          if (menu && !(localStorage.getItem('tablesync-cache') ?? '').includes('"menu"')) return false;
          const name = (await caches.keys()).find((n) => n.startsWith('pages-'));
          if (!name) return false;
          const cache = await caches.open(name);
          return (await Promise.all(wanted.map((p) => cache.match(p)))).every(Boolean);
        }, { wanted: paths, menu: menuSaved }),
      { timeout: 20_000 },
    )
    .toBe(true);
}

async function dishByName(request: APIRequestContext, name: string) {
  const token = await tokenFor(request, 'manager');
  const me = await api<{ memberships: { restaurant: { id: string } }[] }>(request, 'GET', '/auth/me', token);
  const restaurantId = me.memberships[0].restaurant.id;
  const dishes = await api<{ id: string; priceMinor: number; translations: { name: string }[] }[]>(request, 'GET', `/restaurants/${restaurantId}/dishes`, token);
  const dish = dishes.find((d) => d.translations.some((t) => t.name === name))!;
  const [branch] = await api<{ id: string }[]>(request, 'GET', `/restaurants/${restaurantId}/branches`, token);
  return { ...dish, token, branchId: branch.id };
}

async function addToCart(page: Page, dish: string): Promise<void> {
  await page.getByRole('button', { name: new RegExp(dish) }).first().click();
  await page.getByRole('button', { name: 'Add to order' }).click();
}

test.describe('offline mode', () => {
  let context: BrowserContext;
  let page: Page;
  let table: Awaited<ReturnType<typeof createLiveTable>>;

  test.beforeEach(async ({ browser, request }) => {
    table = await createLiveTable(request);
    context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    page = await context.newPage();
  });
  test.afterEach(async () => {
    await context.close();
    await table.cleanup();
  });

  /** The guest's orders as the server has them, read with the token the phone saved. */
  const myOrders = async (request: APIRequestContext): Promise<Order[]> => {
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('tablesync-guest') ?? '{}').state?.token as string);
    const response = await request.fetch(`${BACKEND}/guest/orders?limit=50`, { headers: { Authorization: `Bearer ${token}` } });
    return (await response.json()).data.items as Order[];
  };

  test('the menu, the allergy filter and every guest screen open without a connection, and an order queued offline arrives exactly once', async ({ request }) => {
    await joinAsGuest(page, table, 'Offline Olivia', ['Peanut']);
    await expect(page.getByRole('button', { name: /Garlic Naan/ })).toBeVisible();
    await offlineReady(page, ['/guest/menu', '/guest/orders', '/guest/bill', '/guest/help']);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText(/You are offline\. The menu and your allergy filter still work/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Garlic Naan/ })).toBeVisible();
    // Safety does not depend on the network.
    await expect(page.getByRole('button', { name: /Peanut Chaat/ })).toContainText(/contains peanut|without peanut/i);

    // A screen never opened before still opens, from the saved copy.
    await page.goto('/guest/help');
    await expect(page.getByRole('heading', { name: 'Service requests', exact: true })).toBeVisible();
    await page.goto('/guest/menu');

    await addToCart(page, 'Garlic Naan');
    await page.getByRole('button', { name: /View order \(1\)/ }).click();
    await expect(page.getByText(/kept on this phone and sent as soon as you are connected/)).toBeVisible();
    await page.getByRole('button', { name: 'Send when connected' }).click();
    await expect(page).toHaveURL(/\/guest\/orders$/);
    const pending = page.getByRole('region', { name: 'Orders not sent yet' });
    await expect(pending.getByText('Waiting for connection')).toBeVisible();
    await expect(pending.getByText('1 × Garlic Naan')).toBeVisible();

    // Still queued after the app is closed and reopened offline.
    await page.reload();
    await expect(pending.getByText('1 × Garlic Naan')).toBeVisible();

    const sent: string[] = [];
    page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/v1/guest/orders') && sent.push(r.postData() ?? ''));
    await context.setOffline(false);
    await expect(page.getByText('Order sent to the restaurant')).toBeVisible();
    await expect(pending).toHaveCount(0);
    await expect(page.getByText('Garlic Naan')).toHaveCount(1);

    const orders = await myOrders(request);
    expect(orders).toHaveLength(1);
    expect(orders[0].items.map((i) => i.dishName)).toEqual(['Garlic Naan']);
    expect(sent).toHaveLength(1);
  });

  test('a price that changed while the order waited offline is shown to the guest instead of being charged', async ({ request }) => {
    const naan = await dishByName(request, 'Garlic Naan');
    await joinAsGuest(page, table);
    await offlineReady(page, ['/guest/menu', '/guest/orders']);
    await context.setOffline(true);
    await addToCart(page, 'Garlic Naan');
    await page.getByRole('button', { name: /View order/ }).click();
    await page.getByRole('button', { name: 'Send when connected' }).click();

    await api(request, 'PATCH', `/dishes/${naan.id}`, naan.token, { priceMinor: naan.priceMinor + 5000 });
    try {
      await context.setOffline(false);
      await expect(page.getByText('Some prices have changed. Please check your order and send it again.').first()).toBeVisible();
      await page.getByRole('button', { name: /Check your order/ }).click();
      await expect(page.getByRole('dialog').getByText(/Was/)).toBeVisible();
      await page.getByRole('button', { name: 'Send order' }).click();
      await expect(page.getByText('Order sent to the restaurant')).toBeVisible();

      const orders = await myOrders(request);
      expect(orders).toHaveLength(1);
      expect(orders[0].items[0].unitPriceMinor).toBe(naan.priceMinor + 5000);
    } finally {
      await api(request, 'PATCH', `/dishes/${naan.id}`, naan.token, { priceMinor: naan.priceMinor });
    }
  });

  test('a dish sold out while the order waited is marked, and the rest can be sent once it is removed', async ({ request }) => {
    const naan = await dishByName(request, 'Garlic Naan');
    await joinAsGuest(page, table);
    await offlineReady(page, ['/guest/menu', '/guest/orders']);
    await context.setOffline(true);
    await addToCart(page, 'Garlic Naan');
    await addToCart(page, 'Mint Lemonade');
    await page.getByRole('button', { name: /View order/ }).click();
    await page.getByRole('button', { name: 'Send when connected' }).click();

    const stockout = `/branches/${naan.branchId}/stockouts/${naan.id}`;
    await api(request, 'PUT', stockout, naan.token);
    try {
      await context.setOffline(false);
      await page.getByRole('button', { name: /Check your order/ }).click();
      const sheet = page.getByRole('dialog');
      await expect(sheet.getByText('No longer available', { exact: true })).toBeVisible();
      await expect(sheet.getByRole('button', { name: 'Send order' })).toBeDisabled();
      await sheet.getByRole('button', { name: 'Remove Garlic Naan' }).click();
      await sheet.getByRole('button', { name: 'Send order' }).click();
      await expect(page.getByText('Order sent to the restaurant')).toBeVisible();
      const orders = await myOrders(request);
      expect(orders.flatMap((o) => o.items.map((i) => i.dishName))).toEqual(['Mint Lemonade']);
    } finally {
      await api(request, 'DELETE', stockout, naan.token);
    }
  });

  test('an order queued but never sent can be taken back and changed', async () => {
    await joinAsGuest(page, table);
    await offlineReady(page, ['/guest/menu', '/guest/orders']);
    await context.setOffline(true);
    await addToCart(page, 'Garlic Naan');
    await page.getByRole('button', { name: /View order/ }).click();
    await page.getByRole('button', { name: 'Send when connected' }).click();
    await page.getByRole('button', { name: 'Change order' }).click();
    await expect(page).toHaveURL(/\/guest\/menu$/);
    await expect(page.getByRole('button', { name: /View order \(1\)/ })).toBeVisible();
  });
});

test('a kitchen screen that loses its connection keeps its session and comes back by itself', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await signInThroughUi(page, 'kitchen');
    await expect(page).toHaveURL(/\/staff\/kitchen$/);
    await offlineReady(page, ['/staff/kitchen']);

    await context.setOffline(true);
    await expect(page.getByText(/You are offline\. Screens show the last update received/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/You are still signed in/)).toBeVisible();

    await context.setOffline(false);
    await expect(page).toHaveURL(/\/staff\/kitchen$/);
    await expect(page.getByRole('heading', { name: 'Kitchen' })).toBeVisible({ timeout: 20_000 });
  } finally {
    await context.close();
  }
});
