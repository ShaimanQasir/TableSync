import { expect, test, type APIRequestContext } from '@playwright/test';
import { api, BACKEND, createLiveTable, tokenFor } from './helpers';

type Floor = { areas: { tables: { id: string; status: string; sessionId: string | null }[] }[] };

/** The floor as the waiter sees it, for one table. */
async function tableOnFloor(request: APIRequestContext, tableId: string) {
  const token = await tokenFor(request, 'manager');
  const me = await api<{ memberships: { restaurant: { id: string } }[] }>(request, 'GET', '/auth/me', token);
  const [branch] = await api<{ id: string }[]>(request, 'GET', `/restaurants/${me.memberships[0].restaurant.id}/branches`, token);
  const floor = await api<Floor>(request, 'GET', `/branches/${branch.id}/floor`, token);
  return { branchId: branch.id, token, table: floor.areas.flatMap((a) => a.tables).find((t) => t.id === tableId)! };
}

async function requireCode(request: APIRequestContext, branchId: string, token: string, required: boolean) {
  const response = await request.patch(`${BACKEND}/branches/${branchId}`, { headers: { Authorization: `Bearer ${token}` }, data: { selfOpenSessions: !required } });
  expect(response.ok()).toBe(true);
}

test.describe('scanning a table code', () => {
  test('a scan opens the menu with nothing to type, even at a table nobody has opened', async ({ page, request }) => {
    const table = await createLiveTable(request);
    try {
      // Start from a free table: no waiter involvement at all.
      const token = await tokenFor(request, 'waiter');
      await api(request, 'POST', `/sessions/${table.sessionId}/close`, token, {});
      await page.goto(`/r/demo-cafe/t/${table.qrToken}`);
      await expect(page).toHaveURL(/\/guest\/menu$/);
      await expect(page.getByText(`You're at table ${table.label} as Guest 1`)).toBeVisible();
      await expect(page.getByRole('textbox', { name: /name|code/i })).toHaveCount(0);
      expect((await tableOnFloor(request, table.tableId)).table.status).toBe('SEATED');

      await test.step('the allergy question is answered once and remembered', async () => {
        await page.getByRole('button', { name: 'Tell us' }).click();
        await page.getByLabel('Your name (optional)').fill('Hina');
        await page.getByRole('checkbox', { name: 'Peanut' }).click();
        await page.getByRole('button', { name: 'Save' }).click();
        await expect(page.getByText('Avoiding:')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Tell us' })).toHaveCount(0);
      });

      await test.step('scanning again goes straight back to the menu', async () => {
        await page.goto(`/r/demo-cafe/t/${table.qrToken}`);
        await expect(page).toHaveURL(/\/guest\/menu$/);
        await expect(page.getByText('Avoiding:')).toBeVisible();
      });

      await test.step('after the visit ends, a new scan seats again but a reloaded old tab asks first', async () => {
        const { table: seated } = await tableOnFloor(request, table.tableId);
        await api(request, 'POST', `/sessions/${seated.sessionId}/close`, await tokenFor(request, 'waiter'), {});
        await page.goto(`/r/demo-cafe/t/${table.qrToken}`, { waitUntil: 'commit' });
        // A fresh scan seats again, with the name and allergies filled in from the phone.
        await expect(page).toHaveURL(/\/guest\/menu$/);
        await expect(page.getByText('Avoiding:')).toBeVisible();
        const again = (await tableOnFloor(request, table.tableId)).table;
        await api(request, 'POST', `/sessions/${again.sessionId}/close`, await tokenFor(request, 'waiter'), {});

        await page.evaluate((path) => history.replaceState(null, '', path), `/r/demo-cafe/t/${table.qrToken}`);
        await page.reload();
        await expect(page.getByText('Your last visit at this table has ended')).toBeVisible();
        expect((await tableOnFloor(request, table.tableId)).table.status).toBe('FREE');
        await page.getByRole('button', { name: 'Start a new order' }).click();
        await expect(page).toHaveURL(/\/guest\/menu$/);
      });
      const last = (await tableOnFloor(request, table.tableId)).table;
      await api(request, 'POST', `/sessions/${last.sessionId}/close`, await tokenFor(request, 'waiter'), {});
    } finally {
      await table.cleanup();
    }
  });

  test('a branch can ask for the waiter’s code: only that one field appears', async ({ page, request }) => {
    const table = await createLiveTable(request);
    const { branchId, token } = await tableOnFloor(request, table.tableId);
    await requireCode(request, branchId, token, true);
    try {
      await page.goto(`/r/demo-cafe/t/${table.qrToken}`);
      await expect(page.getByLabel('Table code')).toBeVisible();
      await expect(page.getByRole('textbox')).toHaveCount(1);
      await page.getByLabel('Table code').fill(table.joinCode.toLowerCase());
      await page.getByRole('button', { name: /Start ordering/ }).click();
      await expect(page).toHaveURL(/\/guest\/menu$/);
    } finally {
      await requireCode(request, branchId, token, false);
      await table.cleanup();
    }
  });
});
