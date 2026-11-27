import { expect, test, type Page } from '@playwright/test';
import { joinAsGuest } from './guest-helpers';
import { createLiveTable } from './helpers';

const phone = { viewport: { width: 390, height: 844 } };
const answers = (page: Page) => page.getByRole('region', { name: 'Question' }).getByRole('button');

test.describe('table games', () => {
  test('guest can open the game page from a deep link and reload it', async ({ browser, request }) => {
    const table = await createLiveTable(request);
    const context = await browser.newContext(phone);
    const page = await context.newPage();
    try {
      await joinAsGuest(page, table);
      await page.goto('/guest/play');
      await expect(page.getByRole('heading', { name: 'Play', exact: true })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Menu Quiz' })).toBeVisible();

      await page.reload();
      await expect(page.getByRole('heading', { name: 'Play', exact: true })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Menu Quiz' })).toBeVisible();
    } finally {
      await context.close();
      await table.cleanup();
    }
  });

  test('two phones at one table play Menu Quiz together', async ({ browser, request }) => {
    test.setTimeout(90_000);
    const table = await createLiveTable(request);
    const contexts = await Promise.all([browser.newContext(phone), browser.newContext(phone)]);
    const [host, friend] = await Promise.all(contexts.map((c) => c.newPage()));
    try {
      await joinAsGuest(host, table, 'Aisha');
      await joinAsGuest(friend, table, 'Bilal');
      await host.getByRole('link', { name: 'Play', exact: true }).click();
      await host.getByRole('button', { name: 'Play with the table' }).click();
      await friend.getByRole('link', { name: 'Play', exact: true }).click();
      await friend.getByRole('button', { name: 'Join' }).click();
      await expect(host.getByRole('list', { name: 'Players' })).toContainText('Bilal');
      await host.getByRole('button', { name: 'Start the quiz' }).click();

      await expect(friend.getByText('Question 1 of 8')).toBeVisible();
      await answers(host).first().click();
      await expect(host.getByText('Answer sent. Waiting for the others.')).toBeVisible();
      // Nothing gives the answer away while the friend is still choosing.
      await expect(friend.getByText('Correct', { exact: true })).toHaveCount(0);

      // A phone that reloads finds its seat again.
      await friend.reload();
      await expect(friend.getByText('Question 1 of 8')).toBeVisible();
      await answers(friend).first().click();
      // Both reveals are checked before either phone is allowed to move on: the answer shows for a few seconds only.
      await Promise.all([host, friend].map(async (page) => {
        await expect(page.getByText('Correct', { exact: true })).toBeVisible();
        await expect(page.getByRole('list', { name: 'Scores' })).toContainText('Bilal');
      }));
      for (const page of [host, friend]) await expect(page.getByText('Question 2 of 8')).toBeVisible({ timeout: 10_000 });

      expect(await host.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await friend.getByRole('button', { name: 'Leave game' }).click();
      await expect(friend.getByRole('button', { name: 'Play solo' })).toBeVisible();
    } finally {
      await Promise.all(contexts.map((c) => c.close()));
      await table.cleanup();
    }
  });

  test('solo play carries on without a connection', async ({ browser, request }) => {
    const table = await createLiveTable(request);
    const context = await browser.newContext(phone);
    const page = await context.newPage();
    try {
      await joinAsGuest(page, table);
      await page.getByRole('link', { name: 'Play', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Play solo' })).toBeEnabled();
      await context.setOffline(true);
      await page.getByRole('button', { name: 'Play solo' }).click();
      await expect(page.getByText('Question 1 of 8')).toBeVisible();
      await answers(page).first().click();
      await expect(page.getByText('Correct', { exact: true })).toBeVisible();
      await expect(page.getByText('Question 2 of 8')).toBeVisible({ timeout: 10_000 });
    } finally {
      await context.close();
      await table.cleanup();
    }
  });
});
