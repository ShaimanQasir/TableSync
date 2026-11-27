import { Message, setResponseMessage } from '../../common/http/response-envelope';
import { Body, Controller, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { branchCallsQuery, createCallBody, resolveCallBody } from '@tablesync/contracts';
import type { Response } from 'express';
import { CurrentGuest, CurrentUser, Guest, Scoped, Staff } from '../../common/auth/auth.decorators';
import type { GuestPrincipal, StaffPrincipal } from '../../common/auth/principal';
import { FLOOR } from '../../common/auth/roles';
import { createDto } from '../../common/http/create-dto';
import { BranchParams, CallParams } from '../../common/http/params.dto';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { CallsService } from './calls.service';

class CreateCallDto extends createDto(createCallBody) {}
class BranchCallsQueryDto extends createDto(branchCallsQuery) {}
class ResolveCallDto extends createDto(resolveCallBody) {}

@Controller()
export class CallsController {
  constructor(private readonly calls: CallsService) {}

  /** 201 for a new call, 200 when the same kind was already open (nothing new is created). */
  @Post('guest/calls')
  @Message('Staff called')
  @Guest()
  @RateLimit('call')
  async create(@CurrentGuest() guest: GuestPrincipal, @Body() body: CreateCallDto, @Res({ passthrough: true }) res: Response) {
    const { call, created } = await this.calls.create(guest.guestId, guest.sessionId, body.kind, body.note, body.quantity, body.itemKey, body.expectedUnitPriceMinor);
    res.status(created ? 201 : 200);
    if (!created) setResponseMessage(res, 'Staff were already called');
    return call;
  }

  @Get('guest/calls')
  @Message('Calls loaded')
  @Guest(false)
  mine(@CurrentGuest() guest: GuestPrincipal) {
    return this.calls.listForGuest(guest.guestId);
  }

  @Get('guest/service-items')
  @Message('Service items loaded')
  @Guest(false)
  catalog(@CurrentGuest() guest: GuestPrincipal) {
    return this.calls.catalog(guest.sessionId);
  }

  @Get('branches/:branchId/calls')
  @Message('Calls loaded')
  @Staff(...FLOOR)
  @Scoped('branch', 'branchId')
  inbox(@Param() p: BranchParams, @Query() q: BranchCallsQueryDto) {
    return this.calls.listForBranch(p.branchId, q.state, q.limit, q.cursor);
  }

  @Post('calls/:callId/claim')
  @Message('Call claimed')
  @Staff(...FLOOR)
  @Scoped('call', 'callId')
  @HttpCode(200)
  claim(@Param() p: CallParams, @CurrentUser() user: StaffPrincipal) {
    return this.calls.claim(p.callId, user.userId);
  }

  @Post('calls/:callId/resolve')
  @Message('Call resolved')
  @Staff(...FLOOR)
  @Scoped('call', 'callId')
  @HttpCode(200)
  resolve(@Param() p: CallParams, @Body() body: ResolveCallDto, @CurrentUser() user: StaffPrincipal) {
    return this.calls.resolve(p.callId, body.unitPriceMinor, user.userId);
  }
}
