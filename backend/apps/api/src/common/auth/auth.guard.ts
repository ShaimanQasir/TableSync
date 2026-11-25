import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ERROR_CODES } from '@tablesync/contracts';
import { conflict, forbidden, unauthenticated } from '../errors/app-error';
import { AUTH_KEY, type AuthMeta } from './auth.decorators';
import type { AuthedRequest } from './principal';
import { PrincipalLoader } from './principal-loader.service';
import { TokenService } from './token.service';

const DEFAULT_META: AuthMeta = { kind: 'staff', roles: [] };

/** Global guard: authenticates the caller according to the route's @Public / @Staff / @Guest declaration. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly loader: PrincipalLoader,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<AuthMeta | undefined>(AUTH_KEY, [context.getHandler(), context.getClass()]) ?? DEFAULT_META;
    if (meta.kind === 'public') return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (!token) throw unauthenticated('A bearer access token is required');

    if (meta.kind === 'staff') {
      const claims = await this.tokens.verifyStaff(token);
      const principal = claims && (await this.loader.staff(claims.userId));
      if (!principal) throw unauthenticated('The access token is invalid or expired');
      if (meta.roles.length > 0 && !principal.memberships.some((m) => meta.roles.includes(m.role))) throw forbidden();
      req.principal = principal;
      return true;
    }

    const claims = await this.tokens.verifyGuest(token);
    const principal = claims && (await this.loader.guest(claims.guestId, claims.sessionId));
    if (!principal) throw unauthenticated('The guest token is invalid or expired');
    if (meta.requireOpenSession && !principal.sessionOpen) throw conflict(ERROR_CODES.SESSION_CLOSED, 'This table session is closed');
    req.principal = principal;
    return true;
  }
}
