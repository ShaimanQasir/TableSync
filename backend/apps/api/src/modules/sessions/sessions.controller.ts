import { Message } from '../../common/http/response-envelope';
import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { CurrentGuest, CurrentScope, CurrentUser, Guest, Public, Scoped, Staff } from '../../common/auth/auth.decorators';
import type { GuestPrincipal, Scope, StaffPrincipal } from '../../common/auth/principal';
import { FLOOR } from '../../common/auth/roles';
import { SessionParams, TableParams } from '../../common/http/params.dto';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { JoinSessionDto, MoveSessionDto, PreferencesDto, QrParams, WalkInGuestDto } from './sessions.dto';
import { SessionsService } from './sessions.service';

@Controller()
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Get('public/tables/:qrToken')
  @Message('Table found')
  @Public()
  @RateLimit('publicRead')
  describeTable(@Param() p: QrParams) {
    return this.sessions.describeTable(p.qrToken);
  }

  @Post('public/sessions/join')
  @Message('Joined the table')
  @Public()
  @RateLimit('guestJoin')
  @HttpCode(200)
  join(@Body() body: JoinSessionDto) {
    return this.sessions.join(body);
  }

  @Post('tables/:tableId/sessions')
  @Message('Table opened')
  @Staff(...FLOOR)
  @Scoped('table', 'tableId')
  open(@Param() p: TableParams, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.sessions.open(p.tableId, scope.restaurantId, user.userId);
  }

  @Get('sessions/:sessionId')
  @Message('Session loaded')
  @Staff(...FLOOR)
  @Scoped('session', 'sessionId')
  detail(@Param() p: SessionParams) {
    return this.sessions.detail(p.sessionId);
  }

  @Post('sessions/:sessionId/close')
  @Message('Table closed')
  @Staff(...FLOOR)
  @Scoped('session', 'sessionId')
  @HttpCode(200)
  close(@Param() p: SessionParams, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.sessions.close(p.sessionId, scope.restaurantId, user.userId);
  }

  @Post('sessions/:sessionId/move')
  @Message('Table moved')
  @Staff(...FLOOR)
  @Scoped('session', 'sessionId')
  @HttpCode(200)
  move(@Param() p: SessionParams, @Body() body: MoveSessionDto, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.sessions.move(p.sessionId, body.tableId, scope.branchId as string, scope.restaurantId, user.userId);
  }

  @Post('sessions/:sessionId/guests')
  @Message('Guest added')
  @Staff(...FLOOR)
  @Scoped('session', 'sessionId')
  addWalkIn(@Param() p: SessionParams, @Body() body: WalkInGuestDto) {
    return this.sessions.addWalkIn(p.sessionId, body);
  }

  @Get('guest/session')
  @Message('Session loaded')
  @Guest(false)
  guestSession(@CurrentGuest() guest: GuestPrincipal) {
    return this.sessions.guestContext(guest.guestId);
  }

  @Put('guest/preferences')
  @Message('Preferences saved')
  @Guest()
  preferences(@CurrentGuest() guest: GuestPrincipal, @Body() body: PreferencesDto) {
    return this.sessions.updatePreferences(guest.guestId, body);
  }
}
