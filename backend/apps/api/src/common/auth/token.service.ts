import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';

export const ACCESS_TOKEN_TTL_SEC = 15 * 60;
export const GUEST_TOKEN_TTL_SEC = 12 * 60 * 60;
const ISSUER = 'tablesync';
const ALGORITHM = 'HS256';

/** Signs and verifies access tokens. Staff and guest tokens use different secrets and audiences so they cannot be swapped. */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  signStaff(userId: string): Promise<string> {
    return this.jwt.signAsync({}, {
      subject: userId, audience: 'staff', issuer: ISSUER, algorithm: ALGORITHM,
      secret: this.config.JWT_ACCESS_SECRET, expiresIn: ACCESS_TOKEN_TTL_SEC,
    });
  }

  signGuest(guestId: string, sessionId: string): Promise<string> {
    return this.jwt.signAsync({ sid: sessionId }, {
      subject: guestId, audience: 'guest', issuer: ISSUER, algorithm: ALGORITHM,
      secret: this.config.JWT_GUEST_SECRET, expiresIn: GUEST_TOKEN_TTL_SEC,
    });
  }

  async verifyStaff(token: string): Promise<{ userId: string } | null> {
    const claims = await this.verify<{ sub: string }>(token, 'staff', this.config.JWT_ACCESS_SECRET);
    return claims ? { userId: claims.sub } : null;
  }

  async verifyGuest(token: string): Promise<{ guestId: string; sessionId: string } | null> {
    const claims = await this.verify<{ sub: string; sid: string }>(token, 'guest', this.config.JWT_GUEST_SECRET);
    return claims ? { guestId: claims.sub, sessionId: claims.sid } : null;
  }

  private async verify<T extends object>(token: string, audience: string, secret: string): Promise<T | null> {
    try {
      return await this.jwt.verifyAsync<T>(token, { secret, audience, issuer: ISSUER, algorithms: [ALGORITHM] });
    } catch {
      return null;
    }
  }
}
