import { Message } from '../../common/http/response-envelope';
import { Body, Controller, Post } from '@nestjs/common';
import { CurrentGuest, Guest } from '../../common/auth/auth.decorators';
import type { GuestPrincipal } from '../../common/auth/principal';
import { ReviewDto } from './feedback.dto';
import { FeedbackService } from './feedback.service';

@Controller('guest/reviews')
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Post()
  @Message('Thank you for your review')
  @Guest(false)
  review(@CurrentGuest() guest: GuestPrincipal, @Body() body: ReviewDto) {
    return this.feedback.review(guest, body);
  }
}
