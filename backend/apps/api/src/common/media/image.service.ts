import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ImageStorage } from '../../database/generated/client';
import { IMAGE_STORE, type ImageStore, type SavedImage } from './image-store';

/** How long to stop trying after a failed upload. */
const UPLOAD_PAUSE_MS = 30_000;

/** Failures from the Cloudinary SDK arrive as `Error` or as `{ error: { message } }`. */
const reason = (err: unknown): string =>
  (err as { message?: string })?.message ?? (err as { error?: { message?: string } })?.error?.message ?? 'unknown error';

/**
 * Saving pictures never fails: if the image service cannot be reached the picture is handed back to be kept in the database,
 * and uploads pause for a short while so nobody waits on a broken service. The next save after the pause tries again.
 * Talks to an external service, so never call it inside a database transaction.
 */
@Injectable()
export class ImageService {
  private readonly logger = new Logger(ImageService.name);
  private pausedUntil = 0;

  constructor(@Inject(IMAGE_STORE) private readonly store: ImageStore) {}

  /** Where pictures are meant to be kept. */
  get storage(): ImageStorage {
    return this.store.storage;
  }

  get paused(): boolean {
    return Date.now() < this.pausedUntil;
  }

  async save(image: string, key: string): Promise<SavedImage> {
    if (!this.paused) {
      try {
        return await this.store.save(image, key);
      } catch (err) {
        this.pausedUntil = Date.now() + UPLOAD_PAUSE_MS;
        this.logger.warn(`Could not upload the picture ${key}, keeping it in the database: ${reason(err)}`);
      }
    }
    return { storage: 'DATABASE', imageUrl: image, publicId: null };
  }

  /** Best effort: a picture that cannot be deleted is only an orphaned file. */
  async discard(publicId: string | null | undefined): Promise<void> {
    if (!publicId) return;
    try {
      await this.store.remove(publicId);
    } catch (err) {
      this.logger.warn(`Could not delete the picture ${publicId}: ${reason(err)}`);
    }
  }
}
