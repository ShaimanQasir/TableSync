import { expect, type Page } from '@playwright/test';

/** Scans the table's QR link and joins through the real form, like a guest standing at the table. */
export async function joinAsGuest(page: Page, table: { qrToken: string; label: string; joinCode: string }, name: string, allergens: string[] = []): Promise<void> {
  await page.goto(`/r/demo-cafe/t/${table.qrToken}`);
  await expect(page.getByText(`Table ${table.label}`)).toBeVisible();
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Table code').fill(table.joinCode);
  for (const allergen of allergens) await page.getByRole('checkbox', { name: allergen }).click();
  await page.getByRole('button', { name: /Start ordering/ }).click();
  await expect(page).toHaveURL(/\/guest\/menu$/);
}
