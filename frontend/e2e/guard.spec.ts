import { expect, test } from '@playwright/test';
import { joinAsGuest } from './guest-helpers';
import { createLiveTable } from './helpers';

test.describe('one request at a time', () => {
  test('tapping a button twice sends one request, and the button is disabled while it waits', async ({ page, request }) => {
    const table = await createLiveTable(request);
    try {
      await joinAsGuest(page, table, 'Tapper');
      await page.goto('/guest/help');

      // Hold the answer back so the second tap happens while the first request is still on the wire.
      const posts: string[] = [];
      await page.route('**/v1/guest/calls', async (route) => {
        if (route.request().method() === 'POST') {
          posts.push(route.request().postData() ?? '');
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        await route.continue();
      });

      const water = page.getByRole('button', { name: 'Water' });
      await water.dblclick();
      await expect(water).toBeDisabled();
      await expect(page.getByText(/called|on the way|asked/i).first()).toBeVisible();
      expect(posts).toHaveLength(1);

      // Once the answer has arrived the same request is allowed again (the server then reports the call is already open).
      await expect(water).toBeEnabled();
      await water.click();
      await expect.poll(() => posts.length).toBe(2);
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
