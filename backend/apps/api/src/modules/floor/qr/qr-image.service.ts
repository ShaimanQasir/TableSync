import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { toDataURL } from 'qrcode';
import { FloorRepository } from '../floor.repository';
import { QR_IMAGE_STORE, type QrImageStore, type SavedImage } from './qr-image.store';

/** An image as stored for a table, together with the address it encodes. */
export type QrImage = SavedImage & { targetUrl: string };

export interface QrSubject {
  tableId: string;
  qrToken: string;
  /** The guest address the code must encode right now. */
  targetUrl: string;
  current: QrImage | null;
}

const PNG_OPTIONS = { errorCorrectionLevel: 'M', margin: 2, width: 512 } as const;
/** How long to stop trying after a failed upload. */
const UPLOAD_PAUSE_MS = 30_000;

/** Failures from the Cloudinary SDK arrive as `Error` or as `{ error: { message } }`. */
const reason = (err: unknown): string =>
  (err as { message?: string })?.message ?? (err as { error?: { message?: string } })?.error?.message ?? 'unknown error';

/**
 * Makes sure every table has a picture of its QR code. A picture is (re)made when there is none, when the encoded address changed
 * (new code or new public address) or when the storage setting changed. If uploading fails the picture is kept in the database
 * so it can still be shown and printed. Uploads then pause for a short while, so a slow or broken image service never makes
 * people wait for a QR code; after the pause the next request tries again.
 */
@Injectable()
export class QrImageService {
  private readonly logger = new Logger(QrImageService.name);
  private uploadsPausedUntil = 0;

  constructor(
    private readonly repo: FloorRepository,
    @Inject(QR_IMAGE_STORE) private readonly store: QrImageStore,
  ) {}

  /** Talks to an external service, so never call this inside a database transaction. */
  async ensure({ tableId, qrToken, targetUrl, current }: QrSubject): Promise<QrImage> {
    const matches = current?.targetUrl === targetUrl;
    const paused = Date.now() < this.uploadsPausedUntil;
    // A picture of the right address is good enough when it is where it belongs, or while uploading is paused.
    if (current && matches && (current.storage === this.store.storage || paused)) return current;
    const png = await toDataURL(targetUrl, PNG_OPTIONS);
    // The suffix is derived from the secret code, so the public address of an image cannot be guessed from a table id.
    const key = `${tableId}-${createHash('sha256').update(qrToken).digest('hex').slice(0, 16)}`;
    const inDatabase: SavedImage = { storage: 'DATABASE', imageUrl: png, publicId: null };
    let saved = inDatabase;
    if (!paused) {
      try {
        saved = await this.store.save(png, key);
      } catch (err) {
        this.uploadsPausedUntil = Date.now() + UPLOAD_PAUSE_MS;
        this.logger.warn(`Could not upload the QR image of table ${tableId}, keeping it in the database: ${reason(err)}`);
      }
    }
    const image = { ...saved, targetUrl };
    await this.repo.saveQrImage(tableId, image);
    return image;
  }

  /** Best effort: an image that cannot be deleted is only an orphaned file, and its code no longer works. */
  async discard(image: QrImage | null): Promise<void> {
    if (!image?.publicId) return;
    try {
      await this.store.remove(image.publicId);
    } catch (err) {
      this.logger.warn(`Could not delete the QR image ${image.publicId}: ${reason(err)}`);
    }
  }
}
