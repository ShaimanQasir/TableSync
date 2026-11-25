import { Prisma } from './generated/client';

export const isKnownError = (err: unknown, code: string): err is Prisma.PrismaClientKnownRequestError =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

/** P2002: a unique or primary key constraint rejected the write. */
export const isUniqueViolation = (err: unknown): boolean => isKnownError(err, 'P2002');
