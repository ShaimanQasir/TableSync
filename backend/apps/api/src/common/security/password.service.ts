import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';

/** Argon2id password hashing, the single place that knows the algorithm and its parameters. */
@Injectable()
export class PasswordService {
  /** Verified against when an account does not exist, so response time does not reveal which emails are registered. */
  private decoyHash?: Promise<string>;

  hash(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  async verify(hash: string | undefined, password: string): Promise<boolean> {
    const target = hash ?? (await (this.decoyHash ??= this.hash(randomUUID())));
    return (await argon2.verify(target, password)) && hash !== undefined;
  }
}
