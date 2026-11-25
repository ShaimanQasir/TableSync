import { SetMetadata } from '@nestjs/common';
import type { RatePolicyName } from './rate-policies';

export const RATE_LIMIT_KEY = 'rate-limit-policy';

/** Applies a named policy from rate-policies.ts to a route or controller. */
export const RateLimit = (policy: RatePolicyName) => SetMetadata(RATE_LIMIT_KEY, policy);
