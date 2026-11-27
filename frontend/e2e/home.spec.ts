import { expect, test, type Page } from '@playwright/test';
import { toString } from 'qrcode';

const DEMO_PATH = '/r/demo-cafe/t/DEMO-CLIFTON-T1';
const POINTS = ['Order from the seat', 'Cook in order', 'Safe for every guest', 'Settle fairly'];

const scanPhone = (page: Page) => page.getByRole('img', { name: 'Phone scanning the code on table T1' });
const menuPhone = (page: Page) => page.getByRole('img', { name: 'Phone showing the menu' });
const link = (page: Page, name: string) => page.getByRole('link', { name });
const fitsWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

const box = async (page: Page, locator: ReturnType<typeof link>) => {
  const found = await locator.boundingBox();
  if (!found) throw new Error('the element is not on screen');
  return found;
};

const open = async (page: Page, width: number, height: number) => {
  await page.setViewportSize({ width, height });
  await page.goto('/');
};

test.describe('home page', () => {
  test('on a wide screen it shows the headline, every destination, four points and both phones', async ({ page }) => {
    await open(page, 1440, 900);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/every table,\s*perfectly timed/i);
    await expect(page.getByText('Scan the code on your table and the menu is in your hand. No app, no account.')).toBeVisible();
    await expect(link(page, 'Scan your table')).toHaveAttribute('href', '/scan');
    await expect(link(page, 'View demo')).toHaveAttribute('href', DEMO_PATH);
    await expect(link(page, 'Staff sign in')).toHaveAttribute('href', '/login');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(POINTS);
    await expect(scanPhone(page)).toBeVisible();
    await expect(menuPhone(page)).toBeVisible();
  });

  test('the code in the scanning phone opens the demo table at the address the visitor is on', async ({ page, baseURL }) => {
    await open(page, 1440, 900);
    const svg = await toString(new URL(DEMO_PATH, baseURL).toString(), { type: 'svg', margin: 4, errorCorrectionLevel: 'M', color: { dark: '#0c0b08', light: '#f2ecdf' } });
    await expect(page.getByTestId('demo-qr').locator('img')).toHaveAttribute('src', `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  });

  test('on a small laptop it shows only the menu phone', async ({ page }) => {
    await open(page, 1100, 800);
    await expect(menuPhone(page)).toBeVisible();
    await expect(scanPhone(page)).toBeHidden();
  });

  test('on a phone both buttons are visible at once and everything is stacked', async ({ page }) => {
    await open(page, 390, 844);
    for (const name of ['Scan your table', 'View demo']) {
      await expect(link(page, name)).toBeInViewport({ ratio: 1 });
      expect((await box(page, link(page, name))).height).toBeGreaterThanOrEqual(44);
    }
    expect((await box(page, link(page, 'Staff sign in'))).height).toBeGreaterThanOrEqual(44);
    await expect(scanPhone(page)).toBeHidden();
    const phone = await box(page, menuPhone(page));
    const point = await box(page, page.getByRole('heading', { level: 2, name: POINTS[0] }));
    expect(point.y).toBeGreaterThan(phone.y + phone.height);
  });

  test('on the narrowest phone nothing scrolls sideways', async ({ page }) => {
    await open(page, 360, 740);
    expect(await fitsWidth(page)).toBe(true);
    for (const target of [page.getByRole('heading', { level: 1 }), menuPhone(page)]) {
      const { x, width } = await box(page, target);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(360);
    }
    const overflow = await page.getByRole('heading', { level: 1 }).evaluate((h1) => h1.scrollWidth - h1.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('on a short desktop screen the text, points and phones do not overlap', async ({ page }) => {
    await open(page, 1280, 720);
    expect(await fitsWidth(page)).toBe(true);
    const button = await box(page, link(page, 'View demo'));
    const point = await box(page, page.getByRole('heading', { level: 2, name: POINTS[0] }));
    expect(point.y).toBeGreaterThanOrEqual(button.y + button.height);
    const phones = await box(page, scanPhone(page));
    for (const target of [page.getByRole('heading', { level: 1 }), page.getByRole('heading', { level: 2, name: POINTS[1] })]) {
      const text = await box(page, target);
      expect(text.x + text.width).toBeLessThanOrEqual(phones.x);
    }
    const overflow = await page.getByRole('heading', { level: 1 }).evaluate((h1) => h1.scrollWidth - h1.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('from 1440px up the phones are full size, with the wider margin of the design', async ({ page }) => {
    await open(page, 1440, 900);
    for (const phone of [scanPhone(page), menuPhone(page)]) expect((await box(page, phone)).width).toBeCloseTo(306, 0);
    expect((await box(page, page.getByRole('heading', { level: 1 }))).x).toBeCloseTo(64, 0);
  });

  test('the header lines up with the content at every desktop width', async ({ page }) => {
    for (const width of [1100, 1280, 1440, 1920]) {
      await open(page, width, 900);
      const signIn = await box(page, link(page, 'Staff sign in'));
      const phone = await box(page, menuPhone(page));
      expect(Math.abs(signIn.x + signIn.width - (phone.x + phone.width)), `right edges at ${width}px`).toBeLessThanOrEqual(1);
    }
  });

  test('on desktop the whole page fits the window without scrolling', async ({ page }) => {
    // 1521 x 825 is a 1920 x 1080 laptop at 125% scaling; the others are common smaller windows.
    for (const [width, height] of [[1521, 825], [1920, 960], [1440, 900], [1366, 650], [1280, 720], [1280, 600], [1100, 700], [1024, 620]]) {
      await open(page, width, height);
      const overflow = await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
      expect(overflow, `extra height at ${width} x ${height}`).toBeLessThanOrEqual(0);
      await expect(menuPhone(page), `menu phone at ${width} x ${height}`).toBeInViewport({ ratio: 1 });
      // The page clips what spills out, so check the last point itself is on screen and below the buttons.
      const last = page.getByRole('heading', { level: 2, name: POINTS[3] });
      await expect(last, `last point at ${width} x ${height}`).toBeInViewport({ ratio: 1 });
      const buttons = await box(page, link(page, 'View demo'));
      const first = await box(page, page.getByRole('heading', { level: 2, name: POINTS[0] }));
      expect(first.y, `points clear of the buttons at ${width} x ${height}`).toBeGreaterThanOrEqual(buttons.y + buttons.height);
    }
  });

  test('it stays dark for a visitor who uses the light theme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await open(page, 1440, 900);
    await expect(page.getByRole('main')).toHaveCSS('background-color', 'rgb(12, 11, 8)');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('color', 'rgb(242, 236, 223)');
  });
});
