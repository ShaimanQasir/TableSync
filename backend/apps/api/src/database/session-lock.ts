import type { Db } from './prisma.service';

/**
 * Takes a shared row lock on an OPEN session and reports whether it is still open. Writers that depend on the session
 * (orders, bills) hold it until commit, so closing the table (an UPDATE) must wait for them instead of racing past.
 */
export async function lockOpenSession(db: Db, sessionId: string): Promise<boolean> {
  const rows = await db.$queryRaw<{ id: string }[]>`SELECT id FROM table_sessions WHERE id = ${sessionId}::uuid AND closed_at IS NULL FOR SHARE`;
  return rows.length === 1;
}
