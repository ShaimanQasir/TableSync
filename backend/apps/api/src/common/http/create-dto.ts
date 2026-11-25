import type { z } from 'zod';

export interface ZodDtoStatic<S extends z.ZodType> {
  new (): z.output<S>;
  readonly schema: S;
}

/**
 * Turns a Zod schema from @tablesync/contracts into a class usable as a Nest parameter type:
 * `class LoginDto extends createDto(loginBody) {}` then `@Body() dto: LoginDto`.
 * The global ZodValidationPipe finds `schema` on the class, so every typed input is validated.
 */
export function createDto<S extends z.ZodType>(schema: S): ZodDtoStatic<S> {
  class ZodDto {
    static readonly schema = schema;
  }
  return ZodDto as unknown as ZodDtoStatic<S>;
}
