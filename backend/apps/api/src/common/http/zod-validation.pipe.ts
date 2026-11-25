import { ArgumentMetadata, Injectable, PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { badRequest } from '../errors/app-error';
import type { ZodDtoStatic } from './create-dto';

/**
 * Global pipe. Any @Body / @Query / @Param / @Headers parameter typed with a createDto class is parsed:
 * unknown keys, wrong types and out-of-range values are rejected with field-level errors, and defaults are applied.
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    const schema = (metadata.metatype as Partial<ZodDtoStatic<z.ZodType>> | undefined)?.schema;
    if (!schema) return value;
    const result = schema.safeParse(value ?? {});
    if (result.success) return result.data;
    throw badRequest(
      `The request ${metadata.type === 'custom' ? 'headers are' : metadata.type + ' is'} invalid`,
      result.error.issues.map((i) => ({ path: [metadata.type === 'custom' ? 'headers' : metadata.type, ...i.path.map(String)].join('.'), message: i.message })),
    );
  }
}
