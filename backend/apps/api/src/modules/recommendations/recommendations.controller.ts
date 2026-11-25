import { Message } from '../../common/http/response-envelope';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { recommendationBody } from '@tablesync/contracts';
import { CurrentGuest, Guest } from '../../common/auth/auth.decorators';
import type { GuestPrincipal } from '../../common/auth/principal';
import { createDto } from '../../common/http/create-dto';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { RecommendationsService } from './recommendations.service';

class RecommendationDto extends createDto(recommendationBody) {}

@Controller('guest/recommendations')
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  @Post()
  @Message('Recommendations ready')
  @Guest(false)
  @RateLimit('recommend')
  @HttpCode(200)
  recommend(@CurrentGuest() guest: GuestPrincipal, @Body() body: RecommendationDto) {
    return this.recommendations.recommend(guest.guestId, body);
  }
}
