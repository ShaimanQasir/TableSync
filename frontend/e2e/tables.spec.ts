import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { api, signInThroughUi, tokenFor } from './helpers';

/** Dynamic table management by an owner: add, see the drawing and its QR code, edit, replace the code, remove. */
test.describe('table management', () => {
  test.describe.configure({ mode: 'serial' });
  const stamp = Date.now().toString().slice(-6);
  const areaName = `E2E Rooftop ${stamp}`;
  const label = `R${stamp.slice(-3)}`;
  let context: BrowserContext;
  let page: Page;
  let guestUrl = '';

  const area = () => page.getByRole('region', { name: areaName });
  const tile = () => area().getByRole('button', { name: new RegExp(`^Table ${label},`) });
  const dialog = () => page.getByRole('dialog', { name: `QR code for table ${label}` });
  const picture = () => dialog().getByRole('img', { name: `QR code for table ${label}` });

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await signInThroughUi(page, 'owner');
    await page.goto('/staff/tables');
  });

  // Whatever is left behind (after a failure) is removed through the API.
  test.afterAll(async ({ request }) => {
    await context.close();
    const token = await tokenFor(request, 'manager');
    const me = await api<{ memberships: { restaurant: { id: string } }[] }>(request, 'GET', '/auth/me', token);
    const [branch] = await api<{ id: string }[]>(request, 'GET', `/restaurants/${me.memberships[0].restaurant.id}/branches`, token);
    const floor = await api<{ areas: { id: string; name: string; tables: { id: string }[] }[] }>(request, 'GET', `/branches/${branch.id}/floor`, token);
    const left = floor.areas.find((a) => a.name === areaName);
    if (!left) return;
    for (const table of left.tables) await api(request, 'DELETE', `/tables/${table.id}`, token);
    await api(request, 'DELETE', `/areas/${left.id}`, token);
  });

  test('adds an area and a table with five numbered seats, and shows its new QR code', async () => {
    await page.getByRole('button', { name: 'Add area' }).click();
    await page.getByLabel('Area name').fill(areaName);
    await page.getByRole('dialog').getByRole('button', { name: 'Add area' }).click();
    await expect(area()).toBeVisible();

    await area().getByRole('button', { name: `Add a table to ${areaName}` }).click();
    const form = page.getByRole('dialog', { name: 'Add a table' });
    await form.getByLabel('Table name').fill(label);
    await expect(form.getByLabel('Number of seats')).toHaveText('5');
    await expect(form.getByTestId('chair')).toHaveCount(5);
    await form.getByRole('button', { name: 'Add table and create QR code' }).click();

    await expect(dialog()).toBeVisible();
    await expect(picture()).toHaveAttribute('src', /^(data:image\/png;base64,|https:\/\/res\.cloudinary\.com\/)/);
    await expect(dialog().getByText('5 seats')).toBeVisible();
    guestUrl = (await dialog().getByTitle(/\/r\/demo-cafe\/t\//).innerText()).trim();
  });

  test('closes with Escape, and pressing the table opens its code again', async () => {
    await page.keyboard.press('Escape');
    await expect(dialog()).toHaveCount(0);
    await expect(tile().getByTestId('chair')).toHaveCount(5);
    await tile().click();
    await expect(picture()).toBeVisible();
    // The reveal ends centred on the screen, fully opaque.
    await expect.poll(async () => {
      const box = await dialog().boundingBox();
      return box ? Math.round(Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2)) : 999;
    }).toBeLessThan(3);
    await page.getByRole('button', { name: 'Close QR code' }).click();
  });

  test('the code in the picture opens this table for a guest', async ({ browser }) => {
    const guest = await (await browser.newContext()).newPage();
    await guest.goto(new URL(guestUrl).pathname);
    await expect(guest).toHaveURL(/\/guest\/menu$/);
    await expect(guest.getByText(`Table ${label}`, { exact: true })).toBeVisible();
    await guest.context().close();

    // The scan seated the table: the waiter closes it so the manager can go on editing.
    await page.goto('/staff');
    await page.getByRole('button', { name: new RegExp(`^Table ${label},`) }).click();
    await page.getByRole('button', { name: new RegExp(`Close table ${label}`) }).click();
    await page.getByRole('button', { name: 'Close table', exact: true }).click();
    await expect(page.getByText('Table closed').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: new RegExp(`^Table ${label}, 5 seats, Free`) })).toBeVisible();
    await page.goto('/staff/tables');
  });

  test('edits the seats, and the drawing follows', async () => {
    await area().getByRole('button', { name: `Edit table ${label}` }).click();
    const form = page.getByRole('dialog', { name: `Edit table ${label}` });
    for (let i = 0; i < 3; i++) await form.getByRole('button', { name: 'More seats' }).click();
    await form.getByRole('button', { name: 'Save changes' }).click();
    await expect(tile().getByTestId('chair')).toHaveCount(8);
  });

  test('replacing the code changes the picture and kills the old link', async ({ browser }) => {
    await tile().click();
    const before = await picture().getAttribute('src');
    await dialog().getByRole('button', { name: 'New code' }).click();
    await page.getByRole('button', { name: 'Replace code' }).click();
    await expect(picture()).not.toHaveAttribute('src', before!);
    const guest = await (await browser.newContext()).newPage();
    await guest.goto(new URL(guestUrl).pathname);
    await expect(guest.getByText('Table was not found').first()).toBeVisible();
    await guest.context().close();
    await page.getByRole('button', { name: 'Close QR code' }).click();
  });

  test('a waiter can show the code from the floor but cannot replace it', async ({ browser }) => {
    const waiter = await (await browser.newContext()).newPage();
    await signInThroughUi(waiter, 'qa');
    await waiter.getByRole('button', { name: `QR code for table ${label}` }).click();
    const shown = waiter.getByRole('dialog', { name: `QR code for table ${label}` });
    await expect(shown.getByRole('img')).toBeVisible();
    await expect(shown.getByRole('button', { name: 'New code' })).toHaveCount(0);
    await waiter.context().close();
  });

  test('removes the table, allows the same name again, and removes the empty area', async () => {
    const remove = async () => {
      await area().getByRole('button', { name: `Remove table ${label}` }).click();
      await page.getByRole('button', { name: 'Remove table' }).click();
      await expect(tile()).toHaveCount(0);
    };
    await remove();
    await area().getByRole('button', { name: `Add a table to ${areaName}` }).click();
    await page.getByLabel('Table name').fill(label);
    await page.getByRole('button', { name: 'Add table and create QR code' }).click();
    await expect(dialog()).toBeVisible();
    await page.getByRole('button', { name: 'Close QR code' }).click();
    await remove();

    await area().getByRole('button', { name: `Remove area ${areaName}` }).click();
    await page.getByRole('button', { name: 'Remove area' }).click();
    await expect(area()).toHaveCount(0);
  });
});
