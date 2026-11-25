import { Message } from '../../common/http/response-envelope';
import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { CurrentUser, Public, Staff } from '../../common/auth/auth.decorators';
import type { StaffPrincipal } from '../../common/auth/principal';
import { RequestHeaders } from '../../common/http/request-headers.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { AuthService, REFRESH_TOKEN_TTL_MS, type TokenPair } from './auth.service';
import { ClientHeadersDto, LoginDto, RefreshDto } from './identity.dto';

const REFRESH_COOKIE = 'ts_refresh';
/** The user agent is client-supplied and stored, so it is cut to the length the database allows. */
const userAgentOf = (req: Request): string | null => req.header('user-agent')?.slice(0, 512) ?? null;
const COOKIE_PATH = '/v1/auth';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post('login')
  @Message('Signed in')
  @Public()
  @RateLimit('login')
  @HttpCode(200)
  async login(
    @Body() body: LoginDto,
    @RequestHeaders() headers: ClientHeadersDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { userId, tokens } = await this.auth.login(body.email, body.password, userAgentOf(req));
    return { user: await this.auth.me(userId), ...this.deliver(tokens, headers['x-client-platform'], res) };
  }

  @Post('refresh')
  @Message('Session refreshed')
  @Public()
  @RateLimit('refresh')
  @HttpCode(200)
  async refresh(
    @Body() body: RefreshDto,
    @RequestHeaders() headers: ClientHeadersDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const presented = body.refreshToken ?? (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
    const tokens = await this.auth.refresh(presented, userAgentOf(req));
    return this.deliver(tokens, headers['x-client-platform'], res);
  }

  @Post('logout')
  @Message('Signed out')
  @Public()
  @RateLimit('refresh')
  @HttpCode(200)
  async logout(@Body() body: RefreshDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(body.refreshToken ?? (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions);
  }

  @Get('me')
  @Message('Current user loaded')
  @Staff()
  me(@CurrentUser() user: StaffPrincipal) {
    return this.auth.me(user.userId);
  }

  /** Web gets the refresh token as an httpOnly cookie (out of reach of scripts); mobile gets it in the body. */
  private deliver(tokens: TokenPair, platform: 'web' | 'mobile', res: Response) {
    const { refreshToken, ...rest } = tokens;
    if (platform === 'mobile') return { ...rest, refreshToken };
    res.cookie(REFRESH_COOKIE, refreshToken, { ...this.cookieOptions, maxAge: REFRESH_TOKEN_TTL_MS });
    return rest;
  }

  /** One set of attributes for setting and clearing the cookie: a browser only deletes a cookie whose attributes match. */
  private get cookieOptions(): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: this.config.COOKIE_SECURE ?? this.config.NODE_ENV === 'production', path: COOKIE_PATH };
  }
}
