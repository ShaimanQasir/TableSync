import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@tablesync/contracts';
import { ACCESS_TOKEN_TTL_SEC, TokenService } from '../../common/auth/token.service';
import { AppError, unauthenticated } from '../../common/errors/app-error';
import { PasswordService } from '../../common/security/password.service';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { PrismaService } from '../../database/prisma.service';
import { IdentityRepository } from './identity.repository';

export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface TokenPair {
  accessToken: string;
  expiresInSec: number;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly repo: IdentityRepository,
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async login(email: string, password: string, userAgent: string | null): Promise<{ userId: string; tokens: TokenPair }> {
    const user = await this.repo.findUserByEmail(email);
    const valid = await this.passwords.verify(user?.passwordHash, password);
    if (!user || !valid || user.deactivatedAt) {
      throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'The email or password is incorrect');
    }
    const refreshToken = this.newRefreshToken();
    await this.repo.createToken(this.tokenRecord(user.id, randomUUID(), refreshToken, userAgent));
    return { userId: user.id, tokens: await this.pair(user.id, refreshToken) };
  }

  /** Rotates the refresh token. Presenting an already-used token proves theft, so its whole family is revoked. */
  async refresh(presented: string | undefined, userAgent: string | null): Promise<TokenPair> {
    if (!presented) throw unauthenticated('A refresh token is required');
    const record = await this.repo.findTokenByHash(this.hash(presented));
    if (!record || record.expiresAt <= new Date() || record.user.deactivatedAt) throw unauthenticated('The refresh token is invalid or expired');
    if (record.revokedAt) return this.reuseDetected(record.familyId);

    const next = this.newRefreshToken();
    const rotated = await this.prisma.transaction(async () => {
      if (!(await this.repo.revokeIfActive(record.id))) return false;
      await this.repo.createToken(this.tokenRecord(record.userId, record.familyId, next, userAgent));
      return true;
    });
    if (!rotated) return this.reuseDetected(record.familyId);
    return this.pair(record.userId, next);
  }

  /** Revokes the whole session family. Idempotent: unknown or already revoked tokens are ignored. */
  async logout(presented: string | undefined): Promise<void> {
    if (!presented) return;
    const record = await this.repo.findTokenByHash(this.hash(presented));
    if (record) await this.repo.revokeFamily(record.familyId);
  }

  async me(userId: string) {
    const user = await this.repo.profile(userId);
    if (!user) throw unauthenticated();
    return {
      id: user.id, email: user.email, fullName: user.fullName,
      memberships: user.memberships.map((m) => ({ role: m.role, restaurant: m.restaurant })),
    };
  }

  private async reuseDetected(familyId: string): Promise<never> {
    await this.repo.revokeFamily(familyId);
    throw new AppError(401, ERROR_CODES.TOKEN_REUSED, 'This refresh token was already used; sign in again');
  }

  private async pair(userId: string, refreshToken: string): Promise<TokenPair> {
    return { accessToken: await this.tokens.signStaff(userId), expiresInSec: ACCESS_TOKEN_TTL_SEC, refreshToken };
  }

  private tokenRecord(userId: string, familyId: string, token: string, userAgent: string | null) {
    return { userId, familyId, tokenHash: this.hash(token), expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS), userAgent };
  }

  private newRefreshToken = (): string => randomBytes(32).toString('base64url');
  private hash = (token: string): string => createHmac('sha256', this.config.REFRESH_TOKEN_PEPPER).update(token).digest('hex');
}
