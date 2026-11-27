import { expect, test } from '@playwright/test';
import { joinAsGuest } from './guest-helpers';
import { createLiveTable, signInThroughUi } from './helpers';

/**
 * The whole product in one sitting, with three real browsers on one table:
 * a guest on their phone, a waiter on the floor, and a cook in the kitchen.
 */
test('guest orders, waiter approves, kitchen cooks, the guest splits and pays, the table closes', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const table = await createLiveTable(request);
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const waiterContext = await browser.newContext();
  const kitchenContext = await browser.newContext();
  const [guest, waiter, kitchen] = await Promise.all([guestContext.newPage(), waiterContext.newPage(), kitchenContext.newPage()]);
  const live = { timeout: 20_000 };
  // This table's ticket on the kitchen display (other tables' tickets may be there too).
  const ticket = kitchen.locator('[data-slot="card"]').filter({ hasText: `Table ${table.label}` });

  try {
    await test.step('guest scans the QR code and joins with a peanut allergy', async () => {
      await joinAsGuest(guest, table, 'Zara', ['Peanut']);
      await expect(guest.getByText('Avoiding:')).toBeVisible();
      await expect(guest.getByRole('button', { name: /Peanut Chaat/ })).toContainText(/contains peanut|without peanut/i);
    });

    await test.step('guest picks a dish, adds two, and sends the order', async () => {
      await guest.getByRole('button', { name: /Garlic Naan/ }).click();
      await guest.getByRole('button', { name: 'More' }).click();
      await guest.getByRole('button', { name: 'Add to order' }).click();
      await guest.getByRole('button', { name: /View order \(2\)/ }).click();
      await guest.getByRole('button', { name: 'Send order' }).click();
      await expect(guest).toHaveURL(/\/guest\/orders$/);
      await expect(guest.getByText('Pending approval')).toBeVisible();
    });

    await test.step('waiter sees the order and approves it (a double click sends one request)', async () => {
      await signInThroughUi(waiter, 'waiter');
      await waiter.goto('/staff/orders');
      await expect(waiter.getByText(`Table ${table.label} · Zara`)).toBeVisible(live);
      const approvals: string[] = [];
      await waiter.route('**/v1/orders/*/approve', async (route) => {
        approvals.push(route.request().url());
        await route.continue();
      });
      await waiter.getByRole('button', { name: 'Approve' }).first().dblclick();
      await expect(waiter.getByText(/approved/i).first()).toBeVisible();
      expect(approvals).toHaveLength(1);
    });

    await test.step('kitchen gets the ticket live, starts it, and marks it ready', async () => {
      await signInThroughUi(kitchen, 'kitchen');
      await expect(kitchen.getByText(`Table ${table.label} · Zara`)).toBeVisible(live);
      await expect(ticket.getByText('2 × Garlic Naan')).toBeVisible();
      await ticket.getByRole('button', { name: 'Start cooking' }).click();
      await ticket.getByRole('button', { name: 'Mark ready' }).click();
      await expect(ticket.getByRole('button', { name: 'Served' })).toBeVisible();
    });

    await test.step('the guest sees the dish become ready without reloading (realtime)', async () => {
      await expect(guest.getByText('Ready')).toBeVisible(live);
    });

    await test.step('kitchen opens the cook recipe, scaled to the order', async () => {
      await ticket.getByRole('button', { name: 'Recipe' }).click();
      await expect(kitchen.getByText('Quantities are already scaled for this order.')).toBeVisible();
      await kitchen.keyboard.press('Escape');
      await ticket.getByRole('button', { name: 'Served' }).click();
    });

    await test.step('guest requests a free glass and the waiter delivers it', async () => {
      await guest.goto('/guest/help');
      await guest.getByRole('button', { name: 'Request Extra glass', exact: true }).click();
      await guest.getByRole('button', { name: 'Send request' }).click();
      await waiter.goto('/staff/calls');
      await expect(waiter.getByText(`Table ${table.label}`)).toBeVisible(live);
      await waiter.getByRole('button', { name: 'Claim' }).first().click();
      await waiter.getByRole('button', { name: 'Mark delivered' }).first().click();
      await expect(waiter.getByText(`Table ${table.label}`, { exact: true })).toHaveCount(0);
      await expect(guest.getByText('Delivered', { exact: true })).toBeVisible(live);
    });

    await test.step('waiter opens the bill from the floor', async () => {
      await waiter.goto('/staff');
      await waiter.getByRole('button', { name: new RegExp(`^Table ${table.label},`) }).click();
      await waiter.getByRole('button', { name: 'Open bill' }).click();
      await expect(waiter.getByRole('button', { name: 'Lock bill' })).toBeVisible();
    });

    await test.step('guest claims their dish', async () => {
      await guest.goto('/guest/bill');
      await guest.getByRole('checkbox', { name: 'I had Garlic Naan' }).click();
      await guest.getByRole('button', { name: 'Save my share' }).click();
      await expect(guest.getByRole('button', { name: 'Save my share' })).toBeDisabled();
    });

    await test.step('waiter locks the bill, and the guest pays by card', async () => {
      await waiter.getByRole('button', { name: 'Lock bill' }).click();
      // Exact: the "Bill locked" notice may still be on screen beside the bill's own "Locked" label.
      await expect(waiter.getByText('Locked', { exact: true })).toBeVisible();
      await guest.reload();
      await guest.getByRole('button', { name: 'Pay my share' }).click();
      await guest.getByRole('button', { name: 'Card', exact: true }).click();
      await guest.getByRole('button', { name: 'Confirm payment' }).click();
      await expect(guest.getByText('Get your receipt')).toBeVisible(live);
    });

    await test.step('waiter closes the table', async () => {
      await waiter.getByRole('button', { name: new RegExp(`Close table ${table.label}`) }).click();
      await waiter.getByRole('button', { name: 'Close table', exact: true }).click();
      await expect(waiter.getByText(/closed/i).first()).toBeVisible();
    });
  } finally {
    await Promise.all([guestContext.close(), waiterContext.close(), kitchenContext.close()]);
    await table.cleanup();
  }
});
