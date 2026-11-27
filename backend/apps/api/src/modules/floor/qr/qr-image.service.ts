import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { toDataURL } from 'qrcode';
import type { SavedImage } from '../../../common/media/image-store';
import { ImageService } from '../../../common/media/image.service';
import { FloorRepository } from '../floor.repository';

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

/**
 * Makes sure every table has a picture of its QR code. A picture is (re)made when there is none, when the encoded address changed
 * (new code or new public address) or when the storage setting changed. While uploading is unavailable the picture is kept in the
 * database (see ImageService), so a code can always be shown and printed.
 */
@Injectable()
export class QrImageService {
  constructor(
    private readonly repo: FloorRepository,
    private readonly images: ImageService,
  ) {}

  /** Talks to an external service, so never call this inside a database transaction. */
  async ensure({ tableId, qrToken, targetUrl, current }: QrSubject): Promise<QrImage> {
    // A picture of the right address is good enough when it is where it belongs, or while uploading is paused.
    if (current?.targetUrl === targetUrl && (current.storage === this.images.storage || this.images.paused)) return current;
    const png = await toDataURL(targetUrl, PNG_OPTIONS);
    // The suffix is derived from the secret code, so the public address of an image cannot be guessed from a table id.
    const key = `qr-${tableId}-${createHash('sha256').update(qrToken).digest('hex').slice(0, 16)}`;
    const image = { ...(await this.images.save(png, key)), targetUrl };
    await this.repo.saveQrImage(tableId, image);
    return image;
  }

  discard(image: QrImage | null): Promise<void> {
    return this.images.discard(image?.publicId);
  }
}
