import { v2 as cloudinary } from 'cloudinary';
import type { AppConfig } from '../../../config/app-config';
import type { QrImageStorage } from '../../../database/generated/client';

export interface SavedImage {
  storage: QrImageStorage;
  /** An https address, or a `data:` URL when the image lives in the database. */
  imageUrl: string;
  /** The Cloudinary asset id, needed to delete it; null for database images. */
  publicId: string | null;
}

/** Where a table's QR picture is kept. */
export interface QrImageStore {
  readonly storage: QrImageStorage;
  /** `png` is a data URL; `key` names the asset and is stable for one table and code, so saving again overwrites it. */
  save(png: string, key: string): Promise<SavedImage>;
  remove(publicId: string): Promise<void>;
}

export const QR_IMAGE_STORE = Symbol('QR_IMAGE_STORE');

const UPLOAD_TIMEOUT_MS = 8000;

/** The SDK reports a refused request only as a status code; say what an operator has to change. */
const explain = (err: unknown): never => {
  if ((err as { http_code?: number })?.http_code === 403) {
    throw new Error('Cloudinary refused the request (403): this API key is not allowed to create or delete assets. Give the key those permissions in the Cloudinary console (Settings > API Keys), then check with npm run check:cloudinary');
  }
  throw err;
};

/** Keeps the picture inside the database row. Needs no external service. */
export class DatabaseQrImageStore implements QrImageStore {
  readonly storage = 'DATABASE';

  async save(png: string): Promise<SavedImage> {
    return { storage: 'DATABASE', imageUrl: png, publicId: null };
  }

  async remove(): Promise<void> {}
}

export class CloudinaryQrImageStore implements QrImageStore {
  readonly storage = 'CLOUDINARY';

  constructor(
    cloudinaryUrl: string,
    private readonly folder: string,
    apiBase: string | undefined,
  ) {
    const { username, password, hostname } = new URL(cloudinaryUrl);
    cloudinary.config({
      cloud_name: hostname,
      api_key: decodeURIComponent(username),
      api_secret: decodeURIComponent(password),
      secure: true,
      ...(apiBase ? { upload_prefix: apiBase } : {}),
    });
  }

  async save(png: string, key: string): Promise<SavedImage> {
    const asset = await cloudinary.uploader
      .upload(png, { public_id: `${this.folder}/${key}`, overwrite: true, invalidate: true, resource_type: 'image', timeout: UPLOAD_TIMEOUT_MS })
      .catch(explain);
    return { storage: 'CLOUDINARY', imageUrl: asset.secure_url, publicId: asset.public_id };
  }

  async remove(publicId: string): Promise<void> {
    await cloudinary.uploader.destroy(publicId, { invalidate: true }).catch(explain);
  }
}

export const createQrImageStore = (config: AppConfig): QrImageStore =>
  config.CLOUDINARY_URL
    ? new CloudinaryQrImageStore(config.CLOUDINARY_URL, config.CLOUDINARY_FOLDER, config.CLOUDINARY_API_BASE)
    : new DatabaseQrImageStore();
