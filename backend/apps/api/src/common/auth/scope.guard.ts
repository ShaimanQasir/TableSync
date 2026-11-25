import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { uuid } from '@tablesync/contracts';
import { AUTH_KEY, SCOPE_KEY, type AuthMeta, type ScopeMeta } from './auth.decorators';
import { badRequest, forbidden, notFound } from '../errors/app-error';
import { roleIn, type AuthedRequest } from './principal';
import { ScopeResolver } from './scope-resolver.service';

/**
 * Global guard for tenant isolation. For routes marked @Scoped it resolves the owning restaurant of the
 * addressed resource, then requires membership (otherwise 404, so ids of other tenants are never confirmed)
 * and one of the roles declared by @Staff (otherwise 403).
 */
@Injectable()
export class ScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly resolver: ScopeResolver,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const scope = this.reflector.getAllAndOverride<ScopeMeta | undefined>(SCOPE_KEY, targets);
    if (!scope) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const principal = req.principal;
    if (principal?.kind !== 'staff') throw forbidden();

    // Guards run before validation pipes, so the id must be checked here or Postgres would reject the cast with a 500.
    const id = (req.params as Record<string, string>)[scope.param];
    if (!uuid.safeParse(id).success) throw badRequest('The request params are invalid', [{ path: `params.${scope.param}`, message: 'Invalid UUID' }]);
    const resolved = await this.resolver.resolve(scope.kind, id as string);
    const role = resolved && roleIn(principal, resolved.restaurantId);
    if (!resolved || !role) throw notFound();

    const meta = this.reflector.getAllAndOverride<AuthMeta | undefined>(AUTH_KEY, targets);
    if (meta?.kind === 'staff' && meta.roles.length > 0 && !meta.roles.includes(role)) throw forbidden();
    req.scope = { restaurantId: resolved.restaurantId, branchId: resolved.branchId, role };
    return true;
  }
}
