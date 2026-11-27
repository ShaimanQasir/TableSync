import { Body, Controller, Delete, Get, Param, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentScope, CurrentUser, Public, Scoped, Staff } from '../../common/auth/auth.decorators';
import type { Scope, StaffPrincipal } from '../../common/auth/principal';
import { MANAGEMENT } from '../../common/auth/roles';
import { DishParams, PhotoParams } from '../../common/http/params.dto';
import { Message } from '../../common/http/response-envelope';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { DishPhotoDto } from './catalog.dto';
import { CatalogService } from './catalog.service';
import { DishPhotoService } from './dish-photo.service';

const ctx = (scope: Scope, user: StaffPrincipal) => ({ restaurantId: scope.restaurantId, actorId: user.userId });
const ONE_YEAR_SEC = 60 * 60 * 24 * 365;

@Controller()
export class DishPhotoController {
  constructor(
    private readonly photos: DishPhotoService,
    private readonly catalog: CatalogService,
  ) {}

  @Put('dishes/:dishId/photo')
  @Message('Photo saved')
  @Staff(...MANAGEMENT)
  @Scoped('dish', 'dishId')
  async set(@Param() p: DishParams, @Body() body: DishPhotoDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    await this.photos.set(ctx(s, u), p.dishId, body.image);
    return this.catalog.getDish(p.dishId);
  }

  @Delete('dishes/:dishId/photo')
  @Message('Photo removed')
  @Staff(...MANAGEMENT)
  @Scoped('dish', 'dishId')
  async remove(@Param() p: DishParams, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    await this.photos.remove(ctx(s, u), p.dishId);
    return this.catalog.getDish(p.dishId);
  }

  /**
   * The one response that is not the JSON envelope: the picture itself, for an <img> tag. Errors still use the envelope.
   * A new photo gets a new id, so the bytes behind an address never change and may be cached forever.
   */
  @Get('public/dish-photos/:photoId')
  @Message('Photo loaded')
  @Public()
  @RateLimit('media')
  async load(@Param() p: PhotoParams, @Res() res: Response): Promise<void> {
    const { mimeType, content } = await this.photos.load(p.photoId);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', `public, max-age=${ONE_YEAR_SEC}, immutable`);
    res.end(Buffer.from(content));
  }
}
