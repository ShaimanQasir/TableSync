import { expect, test } from '@playwright/test';
import { joinAsGuest } from './guest-helpers';
import { createLiveTable } from './helpers';

test.describe('one request at a time', () => {
  test('tapping a button twice sends one request, and the button is disabled while it waits', async ({ page, request }) => {
    const table = await createLiveTable(request);
    try {
      await joinAsGuest(page, table, 'Tapper');
      await page.goto('/guest/help');

      await page.getByRole('button', { name: 'Request Mineral water', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Mineral water', exact: true });

      // Hold the request until the test has checked the pending state, independent of network speed.
      const posts: string[] = [];
      let release!: () => void;
      const held = new Promise<void>((resolve) => { release = resolve; });
      await page.route('**/v1/guest/calls', async (route) => {
        if (route.request().method() === 'POST') {
          posts.push(route.request().postData() ?? '');
          if (posts.length === 1) await held;
        }
        await route.continue();
      });

      const send = dialog.getByRole('button', { name: 'Send request', exact: true });
      try {
        await send.dblclick();
        await expect(send).toBeDisabled();
        await expect.poll(() => posts.length).toBe(1);
        expect(JSON.parse(posts[0])).toMatchObject({ itemKey: 'mineral-water', quantity: 1 });
      } finally {
        release();
      }
      await expect(dialog).toHaveCount(0);

      // Reopening an item already requested must not send it again.
      await page.getByRole('button', { name: 'Request Mineral water', exact: true }).click();
      await expect(dialog.getByRole('button', { name: 'Already requested', exact: true })).toBeDisabled();
      expect(posts).toHaveLength(1);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      // A different item can be requested after the first completes: the guard does not stay locked.
      await page.getByRole('button', { name: 'Request Sparkling water', exact: true }).click();
      const sparkling = page.getByRole('dialog', { name: 'Sparkling water', exact: true });
      await sparkling.getByRole('button', { name: 'Send request', exact: true }).click();
      await expect.poll(() => posts.length).toBe(2);
      await expect(sparkling).toHaveCount(0);
      expect(JSON.parse(posts[1])).toMatchObject({ itemKey: 'sparkling-water', quantity: 1 });
    } finally {
      await table.cleanup();
    }
  });

  test('a dropped connection does not lose or duplicate an order: it is resent by itself with the same order id', async ({ page, request }) => {
    const table = await createLiveTable(request);
    try {
      await joinAsGuest(page, table, 'Flaky');
      await page.getByRole('button', { name: /Garlic Naan/ }).click();
      await page.getByRole('button', { name: 'Add to order' }).click();
      await page.getByRole('button', { name: /View order/ }).click();

      const sent: { clientUuid: string }[] = [];
      let failNext = true;
      await page.route('**/v1/guest/orders', async (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        sent.push(route.request().postDataJSON() as { clientUuid: string });
        if (failNext) {
          failNext = false;
          return route.abort('connectionreset');
        }
        return route.continue();
      });

      await page.getByRole('button', { name: 'Send order' }).click();
      await expect(page).toHaveURL(/\/guest\/orders$/);
      // The first send was cut off; the outbox sends it again a moment later without the guest doing anything.
      await expect(page.getByText('Order sent to the restaurant')).toBeVisible();
      await expect(page.getByRole('region', { name: 'Orders not sent yet' })).toHaveCount(0);

      expect(sent).toHaveLength(2);
      expect(sent[1].clientUuid).toBe(sent[0].clientUuid);
      await expect(page.getByText('Garlic Naan')).toHaveCount(1);
    } finally {
      await table.cleanup();
    }
  });
});
