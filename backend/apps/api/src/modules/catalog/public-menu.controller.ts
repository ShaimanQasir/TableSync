import { Message } from '../../common/http/response-envelope';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { Public } from '../../common/auth/auth.decorators';
import { HttpCache } from '../../common/http/http-cache';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { PublicMenuParamsDto, PublicMenuQueryDto } from './catalog.dto';
import { PublicMenuService } from './public-menu.service';

@Controller('public/menu')
export class PublicMenuController {
  constructor(private readonly menu: PublicMenuService) {}

  /** The guest menu: cached in Redis server-side and revalidated by phones through ETag. */
  @Get(':restaurantSlug')
  @Message('Menu loaded')
  @Public()
  @RateLimit('publicRead')
  @HttpCache({ visibility: 'public', maxAgeSec: 30, staleWhileRevalidateSec: 300 })
  get(@Param() p: PublicMenuParamsDto, @Query() q: PublicMenuQueryDto) {
    return this.menu.getBySlug(p.restaurantSlug, q.branchId, q.locale);
  }
}
