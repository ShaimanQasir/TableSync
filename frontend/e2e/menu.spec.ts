import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { joinAsGuest } from './guest-helpers';
import { api, createLiveTable, signInThroughUi, tokenFor } from './helpers';

/** Menu management: a manager builds a category with dishes, changes prices and order, and a guest sees each change. */
test.describe('menu management', () => {
  test.describe.configure({ mode: 'serial' });
  const stamp = Date.now().toString().slice(-6);
  const category = `E2E Specials ${stamp}`;
  const renamed = `E2E Chef's Table ${stamp}`;
  const first = `E2E Pulao ${stamp}`;
  const second = `E2E Kheer ${stamp}`;
  const station = `E2E Tandoor ${stamp}`;
  const ingredient = `E2E Cashew ${stamp}`;
  let context: BrowserContext;
  let page: Page;

  const section = (name: string) => page.getByRole('region', { name });
  const tile = (name: string) => page.getByRole('article', { name });
  const editor = () => page.getByRole('dialog', { name: /Add a dish|Edit dish/ });

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await signInThroughUi(page, 'owner');
    await page.goto('/staff/menu');
  });

  // Whatever is left behind (also after a failure) is removed through the API.
  test.afterAll(async ({ request }) => {
    await context.close();
    const token = await tokenFor(request, 'manager');
    const me = await api<{ memberships: { restaurant: { id: string } }[] }>(request, 'GET', '/auth/me', token);
    const base = `/restaurants/${me.memberships[0].restaurant.id}`;
    type Named = { id: string; translations: { name: string }[] };
    const mine = (items: Named[]) => items.filter((i) => i.translations.some((t) => t.name.endsWith(stamp)));
    for (const dish of mine(await api<Named[]>(request, 'GET', `${base}/dishes`, token))) await api(request, 'DELETE', `/dishes/${dish.id}`, token);
    for (const item of mine(await api<Named[]>(request, 'GET', `${base}/categories`, token))) await api(request, 'DELETE', `/categories/${item.id}`, token);
    for (const item of mine(await api<Named[]>(request, 'GET', `${base}/ingredients`, token))) await api(request, 'DELETE', `/ingredients/${item.id}`, token);
    const stations = await api<{ id: string; name: string }[]>(request, 'GET', `${base}/stations`, token);
    for (const item of stations.filter((s) => s.name.endsWith(stamp))) await api(request, 'DELETE', `/stations/${item.id}`, token);
  });

  test('adds a category in both languages', async () => {
    await page.getByRole('button', { name: 'Add category' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add a category' });
    await dialog.getByRole('button', { name: 'Create category' }).click();
    await expect(dialog.getByText('This field is required')).toBeVisible();
    await dialog.getByLabel('Category name (English)').fill(category);
    await dialog.getByLabel(/^Name in /).fill('خاص');
    await dialog.getByRole('button', { name: 'Create category' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(section(category).getByText('خاص')).toBeVisible();
    await expect(section(category).getByText('0 dishes')).toBeVisible();
  });

  test('adds a dish with a new station, a new ingredient, a recipe and a photo', async () => {
    await section(category).getByRole('button', { name: `Add a dish to ${category}` }).click();
    await editor().getByRole('button', { name: 'Add to menu' }).click();
    await expect(editor().getByRole('alert')).toBeVisible();
    await expect(editor().getByText('Give the dish a name')).toBeVisible();
    await expect(editor().getByText(/Add at least one ingredient/)).toBeVisible();

    // A real picture, much larger than the upload limit before it is shrunk in the browser.
    const picture = await page.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 2400, height: 1600 });
      const context = canvas.getContext('2d')!;
      const gradient = context.createLinearGradient(0, 0, 2400, 1600);
      gradient.addColorStop(0, '#f59e0b');
      gradient.addColorStop(1, '#7c2d12');
      context.fillStyle = gradient;
      context.fillRect(0, 0, 2400, 1600);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await editor().getByLabel('Dish photo file').setInputFiles({ name: 'pulao.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') });
    await expect(editor().getByRole('img', { name: /Photo of/ })).toBeVisible();

    await editor().getByLabel('Dish name (English)').fill(first);
    await editor().getByLabel('Description (English)').fill('Rice cooked in stock with whole spices.');
    await editor().getByLabel('Price', { exact: true }).fill('1,250');
    // A problem disappears as soon as it is fixed.
    await expect(editor().getByText('Give the dish a name')).toHaveCount(0);

    await editor().getByRole('button', { name: 'New station' }).click();
    const stationDialog = page.getByRole('dialog', { name: 'New kitchen station' });
    await stationDialog.getByLabel('Station name').fill(station);
    await stationDialog.getByRole('button', { name: 'Create station' }).click();
    await expect(stationDialog).toHaveCount(0);
    await expect(editor().getByRole('combobox', { name: 'Kitchen station' })).toContainText(station);

    await editor().getByRole('button', { name: 'New ingredient' }).click();
    const ingredientDialog = page.getByRole('dialog', { name: 'New ingredient' });
    await ingredientDialog.getByLabel('Ingredient name (English)').fill(ingredient);
    await ingredientDialog.getByRole('checkbox', { name: 'Tree nut' }).click();
    await ingredientDialog.getByRole('button', { name: 'Create ingredient' }).click();
    await expect(ingredientDialog).toHaveCount(0);
    await editor().getByLabel(`Amount of ${ingredient}`).fill('40');
    await editor().getByRole('checkbox', { name: 'Guests may leave it out' }).click();

    await editor().getByRole('button', { name: 'Spice level 2' }).click();
    await editor().getByRole('button', { name: 'Add step' }).click();
    await editor().getByLabel('Step 1', { exact: true }).fill('Toast the nuts, then steam the rice.');
    await editor().getByLabel('Minutes for step 1').fill('20');
    await editor().getByRole('button', { name: 'Add to menu' }).click();
    await expect(editor()).toHaveCount(0);

    await expect(tile(first).getByRole('button', { name: `Change price of ${first}` })).toContainText('1,250');
    await expect(tile(first).getByText(station)).toBeVisible();
    await expect(tile(first).getByText('Tree nut')).toBeVisible();
    const photo = tile(first).getByRole('img', { name: `Photo of ${first}` });
    await expect(photo).toBeVisible();
    // The stored picture really loads.
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  });

  test('keeps everything when the dish is opened and saved again', async () => {
    await tile(first).getByRole('button', { name: `Edit ${first}` }).click();
    await expect(editor().getByLabel('Price', { exact: true })).toHaveValue('1250');
    await expect(editor().getByLabel(`Amount of ${ingredient}`)).toHaveValue('40');
    await expect(editor().getByLabel('Step 1', { exact: true })).toHaveValue('Toast the nuts, then steam the rice.');
    await expect(editor().getByLabel('Minutes for step 1')).toHaveValue('20');
    await editor().getByLabel('Serves').fill('2');
    await editor().getByRole('button', { name: 'Save dish' }).click();
    await expect(editor()).toHaveCount(0);
    await expect(tile(first).getByRole('img', { name: `Photo of ${first}` })).toBeVisible();
  });

  test('changes the price on the card, and refuses text that is not a price', async () => {
    await tile(first).getByRole('button', { name: `Change price of ${first}` }).click();
    const input = tile(first).getByLabel(`New price of ${first}`);
    await input.fill('cheap');
    await expect(tile(first).getByRole('button', { name: `Save price of ${first}` })).toBeDisabled();
    await input.press('Escape');
    await expect(tile(first).getByRole('button', { name: `Change price of ${first}` })).toContainText('1,250');

    await tile(first).getByRole('button', { name: `Change price of ${first}` }).click();
    await input.fill('1399.50');
    await input.press('Enter');
    await expect(tile(first).getByRole('button', { name: `Change price of ${first}` })).toContainText('1,399.5');
  });

  test('reorders dishes and categories, and renames a category', async () => {
    await section(category).getByRole('button', { name: `Add a dish to ${category}` }).click();
    await editor().getByLabel('Dish name (English)').fill(second);
    await editor().getByLabel('Price', { exact: true }).fill('450');
    await editor().getByRole('combobox', { name: 'Kitchen station' }).click();
    await page.getByRole('option', { name: station }).click();
    await editor().getByRole('combobox', { name: 'Add an ingredient' }).click();
    await page.getByRole('option', { name: ingredient }).click();
    await editor().getByLabel(`Amount of ${ingredient}`).fill('10');
    await editor().getByRole('button', { name: 'Add to menu' }).click();
    await expect(editor()).toHaveCount(0);

    const names = () => section(category).getByRole('article').getByRole('heading').allInnerTexts();
    await expect.poll(names).toEqual([first, second]);
    await tile(second).getByRole('button', { name: `Move ${second} earlier` }).click();
    await expect.poll(names).toEqual([second, first]);

    const headings = () => page.getByRole('main').getByRole('heading', { level: 2 }).allInnerTexts();
    const before = await headings();
    expect(before.at(-1)).toBe(category);
    await page.getByRole('button', { name: `Move category ${category} earlier` }).click();
    await expect.poll(async () => (await headings()).at(-2)).toBe(category);

    await page.getByRole('button', { name: `Rename category ${category}` }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename category' });
    await dialog.getByLabel('Category name (English)').fill(renamed);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(section(renamed).getByText('خاص')).toBeVisible();
    await page.reload();
    await expect.poll(() => section(renamed).getByRole('article').getByRole('heading').allInnerTexts()).toEqual([second, first]);
    await expect.poll(async () => (await headings()).at(-2)).toBe(renamed);
  });

  test('a guest sees the new dishes with price and photo, and sold out ones cannot be ordered', async ({ browser, request }) => {
    const table = await createLiveTable(request);
    const guestContext = await browser.newContext();
    try {
      const guest = await guestContext.newPage();
      await joinAsGuest(guest, table);
      const card = guest.getByRole('button', { name: new RegExp(first) });
      await expect(card).toContainText('1,399.5');
      // Pictures further down load when the guest scrolls to them.
      await card.scrollIntoViewIfNeeded();
      await expect.poll(() => card.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      await card.click();
      await expect(guest.getByRole('dialog').getByRole('img', { name: `Photo of ${first}` })).toBeVisible();
      await guest.keyboard.press('Escape');

      // Live: no reload on the guest's phone.
      await tile(first).getByRole('switch', { name: `${first} available` }).click();
      await expect(card).toContainText('Sold out');
      await tile(first).getByRole('switch', { name: `${first} available` }).click();
      await expect(card).not.toContainText('Sold out');
      await tile(first).getByRole('button', { name: `Change price of ${first}` }).click();
      await tile(first).getByLabel(`New price of ${first}`).fill('1450');
      await tile(first).getByLabel(`New price of ${first}`).press('Enter');
      await expect(card).toContainText('1,450');
    } finally {
      await guestContext.close();
      await table.cleanup();
    }
  });

  test('protects what is in use, then removes dishes, category, ingredient and station', async () => {
    await expect(page.getByRole('button', { name: `Remove category ${renamed} (Move or remove its dishes first)` })).toBeDisabled();
    await page.getByRole('tab', { name: 'Ingredients' }).click();
    await expect(page.getByRole('button', { name: `Remove ingredient ${ingredient} (Dishes still use it)` })).toBeDisabled();
    await page.getByRole('tab', { name: 'Dishes' }).click();

    for (const name of [first, second]) {
      await tile(name).getByRole('button', { name: `Remove ${name}` }).click();
      await page.getByRole('button', { name: 'Remove dish' }).click();
      await expect(tile(name)).toHaveCount(0);
    }
    await page.getByRole('button', { name: `Remove category ${renamed}` }).click();
    await page.getByRole('button', { name: 'Remove category', exact: true }).click();
    await expect(section(renamed)).toHaveCount(0);

    await page.getByRole('tab', { name: 'Ingredients' }).click();
    await page.getByRole('button', { name: `Edit ingredient ${ingredient}` }).click();
    const dialog = page.getByRole('dialog', { name: `Edit ${ingredient}` });
    await expect(dialog.getByRole('checkbox', { name: 'Tree nut' })).toBeChecked();
    await dialog.getByRole('button', { name: 'Save ingredient' }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: `Remove ingredient ${ingredient}` }).click();
    await page.getByRole('button', { name: 'Remove ingredient', exact: true }).click();
    await expect(page.getByRole('group', { name: ingredient })).toHaveCount(0);

    await page.getByRole('tab', { name: 'Kitchen stations' }).click();
    await page.getByRole('button', { name: `Remove station ${station}` }).click();
    await page.getByRole('button', { name: 'Remove station', exact: true }).click();
    await expect(page.getByRole('group', { name: station })).toHaveCount(0);
  });

  test('a waiter gets the sold-out board, not the editor', async ({ browser }) => {
    const waiterContext = await browser.newContext();
    const waiter = await waiterContext.newPage();
    const refused: string[] = [];
    waiter.on('response', (r) => r.status() === 403 && refused.push(r.url()));
    await signInThroughUi(waiter, 'qa');
    await waiter.goto('/staff/menu');
    await expect(waiter.getByRole('switch', { name: 'Garlic Naan available' })).toBeVisible();
    await expect(waiter.getByRole('button', { name: 'Add category' })).toHaveCount(0);
    expect(refused).toEqual([]);
    await waiterContext.close();
  });
});
