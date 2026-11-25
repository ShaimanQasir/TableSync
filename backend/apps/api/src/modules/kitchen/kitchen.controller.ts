import { Message } from '../../common/http/response-envelope';
import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { kdsQuery } from '@tablesync/contracts';
import { CurrentScope, Scoped, Staff } from '../../common/auth/auth.decorators';
import type { Scope } from '../../common/auth/principal';
import { ALL_STAFF, KITCHEN_CREW } from '../../common/auth/roles';
import { createDto } from '../../common/http/create-dto';
import { BranchParams, OrderItemParams } from '../../common/http/params.dto';
import { KitchenService } from './kitchen.service';

class KdsQueryDto extends createDto(kdsQuery) {}

@Controller()
export class KitchenController {
  constructor(private readonly kitchen: KitchenService) {}

  @Get('branches/:branchId/kds')
  @Message('Kitchen board loaded')
  @Staff(...ALL_STAFF)
  @Scoped('branch', 'branchId')
  board(@Param() p: BranchParams, @Query() q: KdsQueryDto, @CurrentScope() scope: Scope) {
    return this.kitchen.board(scope.restaurantId, p.branchId, q.stationId);
  }

  @Post('order-items/:itemId/start')
  @Message('Cooking started')
  @Staff(...KITCHEN_CREW)
  @Scoped('orderItem', 'itemId')
  @HttpCode(200)
  start(@Param() p: OrderItemParams) {
    return this.kitchen.transition(p.itemId, 'start');
  }

  @Post('order-items/:itemId/ready')
  @Message('Item is ready')
  @Staff(...KITCHEN_CREW)
  @Scoped('orderItem', 'itemId')
  @HttpCode(200)
  ready(@Param() p: OrderItemParams) {
    return this.kitchen.transition(p.itemId, 'ready');
  }

  /** Waiters mark food served when they carry it out; kitchen staff may too. */
  @Post('order-items/:itemId/served')
  @Message('Item served')
  @Staff(...ALL_STAFF)
  @Scoped('orderItem', 'itemId')
  @HttpCode(200)
  served(@Param() p: OrderItemParams) {
    return this.kitchen.transition(p.itemId, 'served');
  }
}
