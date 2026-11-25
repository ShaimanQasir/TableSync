import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/**
 * Hands the request headers to a handler parameter typed with a createDto class.
 * Nest never runs pipes on `@Headers()`, but it does on custom decorators, so use this to get header validation.
 */
export const RequestHeaders = createParamDecorator((_data: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<Request>().headers);
