import { Message, setResponseMessage } from '../../common/http/response-envelope';
import { Body, Controller, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentGuest, CurrentScope, CurrentUser, Guest, Scoped, Staff } from '../../common/auth/auth.decorators';
import type { GuestPrincipal, Scope, StaffPrincipal } from '../../common/auth/principal';
import { FLOOR, MANAGEMENT } from '../../common/auth/roles';
import { BranchParams, GuestParams, OrderItemParams, OrderParams } from '../../common/http/params.dto';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { BranchOrdersQueryDto, GuestOrdersQueryDto, RejectOrderDto, SubmitOrderDto, VoidItemDto } from './ordering.dto';
import { OrderingService } from './ordering.service';

@Controller()
export class OrderingController {
  constructor(private readonly ordering: OrderingService) {}

  /** 201 for a new order, 200 with `Idempotent-Replayed: true` when the clientUuid was already accepted. */
  @Post('guest/orders')
  @Message('Order sent')
  @Guest()
  @RateLimit('order')
  async submit(@CurrentGuest() guest: GuestPrincipal, @Body() body: SubmitOrderDto, @Res({ passthrough: true }) res: Response) {
    return this.respond(await this.ordering.submit(guest.guestId, body), res);
  }

  @Get('guest/orders')
  @Message('Orders loaded')
  @Guest(false)
  list(@CurrentGuest() guest: GuestPrincipal, @Query() query: GuestOrdersQueryDto) {
    return this.ordering.listForGuest(guest.guestId, query);
  }

  @Post('guest/orders/:orderId/cancel')
  @Message('Order cancelled')
  @Guest()
  @HttpCode(200)
  cancel(@CurrentGuest() guest: GuestPrincipal, @Param() p: OrderParams) {
    return this.ordering.cancel(guest.guestId, p.orderId);
  }

  @Get('branches/:branchId/orders')
  @Message('Orders loaded')
  @Staff(...FLOOR)
  @Scoped('branch', 'branchId')
  inbox(@Param() p: BranchParams, @Query() query: BranchOrdersQueryDto, @CurrentScope() scope: Scope) {
    return this.ordering.listForBranch(scope.restaurantId, p.branchId, query);
  }

  @Post('orders/:orderId/approve')
  @Message('Order approved')
  @Staff(...FLOOR)
  @Scoped('order', 'orderId')
  @HttpCode(200)
  approve(@Param() p: OrderParams, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.ordering.approve(p.orderId, scope.restaurantId, user.userId);
  }

  @Post('orders/:orderId/reject')
  @Message('Order rejected')
  @Staff(...FLOOR)
  @Scoped('order', 'orderId')
  @HttpCode(200)
  reject(@Param() p: OrderParams, @Body() body: RejectOrderDto, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.ordering.reject(p.orderId, scope.restaurantId, user.userId, body.reason);
  }

  /** Staff take an order for a guest without a phone; it is approved on the spot. */
  @Post('guests/:guestId/orders')
  @Message('Order placed for the guest')
  @Staff(...FLOOR)
  @Scoped('guest', 'guestId')
  async submitFor(@Param() p: GuestParams, @Body() body: SubmitOrderDto, @CurrentUser() user: StaffPrincipal, @Res({ passthrough: true }) res: Response) {
    return this.respond(await this.ordering.submit(p.guestId, body, user.userId), res);
  }

  @Post('order-items/:itemId/void')
  @Message('Item voided')
  @Staff(...MANAGEMENT)
  @Scoped('orderItem', 'itemId')
  @HttpCode(200)
  voidItem(@Param() p: OrderItemParams, @Body() body: VoidItemDto, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.ordering.voidItem(p.itemId, scope.restaurantId, user.userId, body.reason);
  }

  private respond(result: { order: unknown; replayed: boolean }, res: Response) {
    res.status(result.replayed ? 200 : 201);
    if (result.replayed) {
      res.setHeader('Idempotent-Replayed', 'true');
      setResponseMessage(res, 'Order already received');
    }
    return result.order;
  }
}
