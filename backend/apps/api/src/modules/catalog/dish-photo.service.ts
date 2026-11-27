import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@tablesync/contracts';
import { notFound, unprocessable } from '../../common/errors/app-error';
import { ImageService } from '../../common/media/image.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CatalogRepository } from './catalog.repository';
import { MenuChangePublisher } from './menu-change.publisher';
import type { Ctx } from './catalog.service';

/** Where a photo kept in the database is served from (see the public controller). */
export const photoPath = (photoId: string): string => `/v1/public/dish-photos/${photoId}`;

const starts = (bytes: Buffer, ...signature: number[]): boolean => signature.every((byte, i) => bytes[i] === byte);

/** The first bytes of each accepted format: the declared type is never trusted on its own. */
const LOOKS_LIKE: Record<string, (bytes: Buffer) => boolean> = {
  'image/jpeg': (b) => starts(b, 0xff, 0xd8, 0xff),
  'image/png': (b) => starts(b, 0x89, 0x50, 0x4e, 0x47),
  'image/webp': (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP',
};

@Injectable()
export class DishPhotoService {
  constructor(
    private readonly repo: CatalogRepository,
    private readonly prisma: PrismaService,
    private readonly images: ImageService,
    private readonly audit: AuditService,
    private readonly publisher: MenuChangePublisher,
  ) {}

  /** Replaces a dish's photo. `image` is a data URL that the contract has already limited in size and type. */
  async set(ctx: Ctx, dishId: string, image: string): Promise<void> {
    const [header, base64] = image.split(',', 2) as [string, string];
    const mimeType = header.slice('data:'.length, header.indexOf(';'));
    const content = Buffer.from(base64, 'base64');
    if (!LOOKS_LIKE[mimeType]?.(content)) throw unprocessable(ERROR_CODES.VALIDATION_FAILED, 'The file is not the kind of picture it claims to be');

    const id = randomUUID();
    // The upload happens before the transaction: an external call must never hold database locks.
    const saved = await this.images.save(image, `dish-${id}`);
    const inDatabase = saved.storage === 'DATABASE';
    const previous = await this.replace(ctx, dishId, inDatabase ? photoPath(id) : saved.imageUrl, {
      id, storage: saved.storage, mimeType, content: inDatabase ? content : null, publicId: saved.publicId,
    }).catch(async (err: unknown) => {
      await this.images.discard(saved.publicId);
      throw err;
    });
    await this.images.discard(previous);
  }

  async remove(ctx: Ctx, dishId: string): Promise<void> {
    await this.images.discard(await this.replace(ctx, dishId, null, null));
  }

  /** The bytes of a photo kept in the database. */
  async load(photoId: string): Promise<{ mimeType: string; content: Uint8Array }> {
    const photo = await this.repo.photoContent(photoId);
    if (!photo?.content) throw notFound('Photo');
    return { mimeType: photo.mimeType, content: photo.content };
  }

  /** Swaps the stored photo and the dish's picture address together; returns the replaced Cloudinary asset, if any. */
  private replace(ctx: Ctx, dishId: string, imagePath: string | null, photo: Parameters<CatalogRepository['createPhoto']>[1] | null): Promise<string | null> {
    return this.prisma.transaction(async () => {
      const previous = await this.repo.deletePhoto(dishId);
      if (photo) await this.repo.createPhoto(dishId, photo);
      await this.repo.setImagePath(dishId, imagePath);
      await this.audit.record({ restaurantId: ctx.restaurantId, actorUserId: ctx.actorId, action: photo ? 'dish.photo' : 'dish.photo_removed', entityType: 'dish', entityId: dishId });
      this.publisher.publish(ctx.restaurantId);
      return previous;
    });
  }
}
