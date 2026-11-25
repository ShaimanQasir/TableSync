import { z } from 'zod';
import { uuid } from '@tablesync/contracts';
import { badRequest } from '../errors/app-error';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

const cursorSchema = z.object({ t: z.iso.datetime(), id: uuid });

/** Opaque keyset cursor over (timestamp, id): stable under inserts, unlike OFFSET. */
export const encodeCursor = (at: Date, id: string): string =>
  Buffer.from(JSON.stringify({ t: at.toISOString(), id })).toString('base64url');

function decodeCursor(cursor: string): { at: Date; id: string } {
  try {
    const parsed = cursorSchema.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
    return { at: new Date(parsed.t), id: parsed.id };
  } catch {
    throw badRequest('The cursor is invalid');
  }
}

/** Prisma `where` fragment selecting rows strictly older than the cursor, newest-first order. */
export function olderThan<W>(field: string, cursor: string | undefined): W | undefined {
  if (!cursor) return undefined;
  const { at, id } = decodeCursor(cursor);
  return { OR: [{ [field]: { lt: at } }, { [field]: at, id: { lt: id } }] } as W;
}

/** Fetch `limit + 1` rows ordered newest-first; this trims the extra row and builds the next cursor. */
export function toPage<T extends { id: string }>(rows: T[], limit: number, timestamp: (row: T) => Date): Page<T> {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > limit && last ? encodeCursor(timestamp(last), last.id) : null };
}
