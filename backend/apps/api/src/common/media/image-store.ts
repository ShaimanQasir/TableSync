import { v2 as cloudinary } from 'cloudinary';
import type { AppConfig } from '../../config/app-config';
import type { ImageStorage } from '../../database/generated/client';

export interface SavedImage {
  storage: ImageStorage;
  /** An https address, or the `data:` URL that was passed in when the image stays in the database. */
  imageUrl: string;
  /** The Cloudinary asset id, needed to delete it; null for database images. */
  publicId: string | null;
}

/** Where a picture is kept. */
export interface ImageStore {
  readonly storage: ImageStorage;
  /** `image` is a data URL; `key` names the asset, so saving under the same key again overwrites it. */
  save(image: string, key: string): Promise<SavedImage>;
  remove(publicId: string): Promise<void>;
}

export const IMAGE_STORE = Symbol('IMAGE_STORE');

const UPLOAD_TIMEOUT_MS = 8000;

/** The SDK reports a refused request only as a status code; say what an operator has to change. */
const explain = (err: unknown): never => {
  if ((err as { http_code?: number })?.http_code === 403) {
    throw new Error('Cloudinary refused the request (403): this API key is not allowed to create or delete assets. Give the key those permissions in the Cloudinary console (Settings > API Keys), then check with npm run check:cloudinary');
  }
  throw err;
};

/** Leaves the picture to the caller to keep in the database. Needs no external service. */
export class DatabaseImageStore implements ImageStore {
  readonly storage = 'DATABASE';

  async save(image: string): Promise<SavedImage> {
    return { storage: 'DATABASE', imageUrl: image, publicId: null };
  }

  async remove(): Promise<void> {}
}

export class CloudinaryImageStore implements ImageStore {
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

  async save(image: string, key: string): Promise<SavedImage> {
    const asset = await cloudinary.uploader
      .upload(image, { public_id: `${this.folder}/${key}`, overwrite: true, invalidate: true, resource_type: 'image', timeout: UPLOAD_TIMEOUT_MS })
      .catch(explain);
    return { storage: 'CLOUDINARY', imageUrl: asset.secure_url, publicId: asset.public_id };
  }

  async remove(publicId: string): Promise<void> {
    await cloudinary.uploader.destroy(publicId, { invalidate: true }).catch(explain);
  }
}

export const createImageStore = (config: AppConfig): ImageStore =>
  config.CLOUDINARY_URL
    ? new CloudinaryImageStore(config.CLOUDINARY_URL, config.CLOUDINARY_FOLDER, config.CLOUDINARY_API_BASE)
    : new DatabaseImageStore();
