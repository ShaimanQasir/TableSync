import { Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@tablesync/contracts';
import type { GuestPrincipal } from '../../common/auth/principal';
import { conflict } from '../../common/errors/app-error';
import { isUniqueViolation } from '../../database/db-errors';
import { PrismaService } from '../../database/prisma.service';
import type { ReviewDto } from './feedback.dto';

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  /** One review per guest, once they have paid something or the table is closed. */
  async review(guest: GuestPrincipal, dto: ReviewDto) {
    const db = this.prisma.db;
    const paid = guest.sessionOpen ? await db.payment.count({ where: { guestId: guest.guestId, confirmedAt: { not: null } } }) : 1;
    if (paid === 0) throw conflict(ERROR_CODES.CONFLICT, 'You can leave a review after your payment is confirmed');
    try {
      return await db.review.create({ data: { guestId: guest.guestId, rating: dto.rating, comment: dto.comment ?? null }, select: { rating: true, comment: true, createdAt: true } });
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(ERROR_CODES.CONFLICT, 'You have already left a review');
      throw err;
    }
  }
}
