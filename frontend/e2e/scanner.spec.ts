import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { toBuffer } from 'qrcode';
import { writeCameraVideo } from './fake-camera';
import { createLiveTable } from './helpers';

const VIDEO = join(tmpdir(), 'tablesync-camera.y4m');

// Chrome plays the video file as if it were the phone's camera.
test.use({
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${VIDEO}`] },
});

const photo = async (text: string) => ({ name: 'code.png', mimeType: 'image/png', buffer: await toBuffer(text, { width: 600, margin: 4 }) });

test.describe('table code scanner', () => {
  test('the live camera reads the code on a table and the guest joins it', async ({ page, request }) => {
    const table = await createLiveTable(request);
    try {
      // The printed code may name another address (the public one); only its table path is used.
      writeCameraVideo(VIDEO, `https://printed-cards.example/r/demo-cafe/t/${table.qrToken}`);
      await page.goto('/');
      await page.getByRole('link', { name: 'Scan a table code' }).click();
      await expect(page).toHaveURL(/\/scan$/);
      await expect(page.getByText('Table found')).toBeVisible({ timeout: 20_000 });
      // Straight to this table's menu, on this app (not the address printed in the code), with nothing to type.
      await expect(page).toHaveURL(/localhost:\d+\/guest\/menu$/);
      await expect(page.getByText(`Table ${table.label}`, { exact: true })).toBeVisible();
      await page.getByRole('link', { name: 'Scan another table code' }).click();
      await expect(page).toHaveURL(/\/scan$/);
    } finally {
      await table.cleanup();
    }
  });

  test('a code from another website is refused and goes nowhere', async ({ page }) => {
    writeCameraVideo(VIDEO, 'https://evil.example/steal-your-card');
    await page.goto('/scan');
    await expect(page.getByText('That is not a TableSync table code')).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(/\/scan$/);
  });

  test('without camera permission it explains why, and a photo of the code still works', async ({ page, request }) => {
    const table = await createLiveTable(request);
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
      navigator.permissions.query = () => Promise.resolve({ state: 'denied' } as PermissionStatus);
    });
    await page.goto('/scan');
    await expect(page.getByText('Camera access is blocked')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();

    const picker = page.getByLabel('Choose a photo of the table code');
    await picker.setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') });
    await expect(page.getByText('No QR code found in that picture')).toBeVisible();
    await picker.setInputFiles(await photo(`https://printed-cards.example/r/demo-cafe/t/${table.qrToken}`));
    await expect(page).toHaveURL(/\/guest\/menu$/);
    await expect(page.getByText(`Table ${table.label}`, { exact: true })).toBeVisible();
    await table.cleanup();
  });

  test('on an insecure address it offers the photo route instead of a broken camera', async ({ page, request }) => {
    const table = await createLiveTable(request);
    // Browsers remove navigator.mediaDevices on plain http pages (other than localhost).
    await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }));
    await page.goto('/scan');
    await expect(page.getByText('The live camera needs https')).toBeVisible();
    await page.getByLabel('Choose a photo of the table code').setInputFiles(await photo(`http://192.168.1.20/r/demo-cafe/t/${table.qrToken}`));
    await expect(page).toHaveURL(/\/guest\/menu$/);
    await table.cleanup();
  });
});
