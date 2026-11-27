import { expect, type Page } from '@playwright/test';

/**
 * Follows the table's QR link, like a guest scanning it: no name and no code. When a name or allergies are given they are
 * added afterwards from the question on the menu.
 */
export async function joinAsGuest(page: Page, table: { qrToken: string; label: string }, name?: string, allergens: string[] = []): Promise<void> {
  await page.goto(`/r/demo-cafe/t/${table.qrToken}`);
  await expect(page).toHaveURL(/\/guest\/menu$/);
  await expect(page.getByText(`Table ${table.label}`, { exact: true })).toBeVisible();
  if (!name && allergens.length === 0) return;
  await page.getByRole('button', { name: 'Tell us' }).click();
  const dialog = page.getByRole('dialog', { name: 'About you' });
  if (name) await dialog.getByLabel('Your name (optional)').fill(name);
  for (const allergen of allergens) await dialog.getByRole('checkbox', { name: allergen }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
}
