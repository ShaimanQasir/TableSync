import { Message, setResponseMessage } from '../../common/http/response-envelope';
import { Body, Controller, Get, HttpCode, Param, Post, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentGuest, CurrentScope, CurrentUser, Guest, Scoped, Staff } from '../../common/auth/auth.decorators';
import type { GuestPrincipal, Scope, StaffPrincipal } from '../../common/auth/principal';
import { FLOOR } from '../../common/auth/roles';
import { BillParams, PaymentParams, SessionParams } from '../../common/http/params.dto';
import { RequestHeaders } from '../../common/http/request-headers.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { ClaimSharesDto, CreatePaymentDto, FailPaymentDto, IdempotencyHeadersDto, ReceiptDto } from './billing.dto';
import { BillingService } from './billing.service';
import { ReceiptsService } from './receipts.service';

@Controller()
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly receipts: ReceiptsService,
  ) {}

  // ───────── staff ─────────
  @Post('sessions/:sessionId/bills')
  @Message('Bill opened')
  @Staff(...FLOOR)
  @Scoped('session', 'sessionId')
  open(@Param() p: SessionParams, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.billing.open(p.sessionId, scope.restaurantId, user.userId);
  }

  @Get('bills/:billId')
  @Message('Bill loaded')
  @Staff(...FLOOR)
  @Scoped('bill', 'billId')
  get(@Param() p: BillParams) {
    return this.billing.getForStaff(p.billId);
  }

  @Post('bills/:billId/lock')
  @Message('Bill locked')
  @Staff(...FLOOR)
  @Scoped('bill', 'billId')
  @HttpCode(200)
  lock(@Param() p: BillParams, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.billing.lock(p.billId, scope.restaurantId, user.userId);
  }

  @Post('payments/:paymentId/confirm')
  @Message('Payment confirmed')
  @Staff(...FLOOR)
  @Scoped('payment', 'paymentId')
  @HttpCode(200)
  confirm(@Param() p: PaymentParams, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.billing.confirmPayment(p.paymentId, scope.restaurantId, user.userId);
  }

  @Post('payments/:paymentId/fail')
  @Message('Payment rejected')
  @Staff(...FLOOR)
  @Scoped('payment', 'paymentId')
  @HttpCode(200)
  reject(@Param() p: PaymentParams, @Body() body: FailPaymentDto, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.billing.rejectPayment(p.paymentId, scope.restaurantId, user.userId, body.reason);
  }

  // ───────── guest ─────────
  @Get('guest/bills')
  @Message('Bills loaded')
  @Guest(false)
  mine(@CurrentGuest() guest: GuestPrincipal) {
    return this.billing.listForGuest(guest);
  }

  @Put('guest/bills/:billId/shares')
  @Message('Your share was saved')
  @Guest()
  claim(@CurrentGuest() guest: GuestPrincipal, @Param() p: BillParams, @Body() body: ClaimSharesDto) {
    return this.billing.claim(guest, p.billId, body);
  }

  /** 201 for a new payment attempt, 200 with `Idempotent-Replayed: true` when the Idempotency-Key was seen before. */
  @Post('guest/payments')
  @Message('Payment recorded')
  @Guest()
  @RateLimit('payment')
  async pay(@CurrentGuest() guest: GuestPrincipal, @Body() body: CreatePaymentDto, @RequestHeaders() headers: IdempotencyHeadersDto, @Res({ passthrough: true }) res: Response) {
    const { payment, replayed } = await this.billing.pay(guest, body, headers['idempotency-key']);
    res.status(replayed ? 200 : 201);
    if (replayed) {
      res.setHeader('Idempotent-Replayed', 'true');
      setResponseMessage(res, 'Payment already recorded');
    }
    return payment;
  }

  @Post('guest/receipts')
  @Message('Receipt is on its way')
  @Guest(false)
  @RateLimit('receipt')
  @HttpCode(202)
  async receipt(@CurrentGuest() guest: GuestPrincipal, @Body() body: ReceiptDto, @Res({ passthrough: true }) res: Response) {
    const receipt = await this.receipts.request(guest, body);
    if (receipt.status === 'SENT') setResponseMessage(res, 'Receipt was already sent');
    return receipt;
  }
}
