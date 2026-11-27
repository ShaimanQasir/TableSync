/** Named rate-limit policies. Every route uses `default` unless it declares `@RateLimit(name)`. */
export type RateKey = 'ip' | 'principal' | 'ip+email';

export interface RatePolicy {
  limit: number;
  windowSec: number;
  key: RateKey;
}

export const RATE_POLICIES = {
  default: { limit: 300, windowSec: 60, key: 'principal' },
  publicRead: { limit: 120, windowSec: 60, key: 'ip' },
  // Every guest of a venue shares its public IP: each menu change makes all their phones ask again (answered from cache),
  // and a menu loads one picture per dish.
  menu: { limit: 1200, windowSec: 60, key: 'ip' },
  media: { limit: 1200, windowSec: 60, key: 'ip' },
  login: { limit: 5, windowSec: 60, key: 'ip+email' },
  refresh: { limit: 30, windowSec: 60, key: 'ip' },
  // Guests of one venue share the Wi-Fi's public IP, so this must tolerate a busy evening; 120/min still makes join-code guessing infeasible.
  guestJoin: { limit: 120, windowSec: 60, key: 'ip' },
  order: { limit: 10, windowSec: 60, key: 'principal' },
  call: { limit: 6, windowSec: 60, key: 'principal' },
  payment: { limit: 10, windowSec: 60, key: 'principal' },
  recommend: { limit: 20, windowSec: 60, key: 'principal' },
  receipt: { limit: 5, windowSec: 300, key: 'principal' },
} as const satisfies Record<string, RatePolicy>;

export type RatePolicyName = keyof typeof RATE_POLICIES;
