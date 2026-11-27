import { MAX_PHOTO_DATA_URL_LENGTH } from '@tablesync/contracts';

const LONGEST_SIDE = 900;
const QUALITIES = [0.82, 0.7, 0.55, 0.4];

/**
 * Shrinks a picked photo in the browser (longest side 900 px, JPEG) so that any phone picture fits the upload limit and
 * guests download small files. Throws a readable message when the file is not a picture.
 */
export async function shrinkPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That file is not a picture this browser can read.');
  });
  for (const side of [LONGEST_SIDE, 640, 420]) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
    const context = canvas.getContext('2d')!;
    // JPEG has no transparency: paint white behind see-through pictures.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of QUALITIES) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= MAX_PHOTO_DATA_URL_LENGTH) return data;
    }
  }
  throw new Error('That picture is too detailed to upload. Try a different one.');
}
