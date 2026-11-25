import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ERROR_CODES, type PaymentMethod } from '@tablesync/contracts';
import { unprocessable } from '../../common/errors/app-error';

export interface ChargeRequest {
  method: PaymentMethod;
  amountMinor: number;
  cardToken: string | undefined;
  reference: string | undefined;
}

export type ChargeResult =
  | { state: 'PENDING'; providerReference: string | null }
  | { state: 'CONFIRMED'; providerReference: string }
  | { state: 'FAILED'; providerReference: string | null; failureReason: string };

/** Sandbox card and wallet processor. A real gateway adapter would replace this class and nothing else. */
const SANDBOX_TOKENS: Record<string, (ref: string) => ChargeResult> = {
  tok_success: (ref) => ({ state: 'CONFIRMED', providerReference: ref }),
  tok_decline: (ref) => ({ state: 'FAILED', providerReference: ref, failureReason: 'card_declined' }),
  tok_insufficient: (ref) => ({ state: 'FAILED', providerReference: ref, failureReason: 'insufficient_funds' }),
};

/**
 * Cash and bank transfer are real flows that stay PENDING until staff confirm them.
 * Card and wallet run against the sandbox and settle immediately.
 */
@Injectable()
export class PaymentProviders {
  charge(request: ChargeRequest): ChargeResult {
    if (request.method === 'CASH') return { state: 'PENDING', providerReference: null };
    if (request.method === 'BANK_TRANSFER') return { state: 'PENDING', providerReference: request.reference ?? null };
    const outcome = SANDBOX_TOKENS[request.cardToken ?? ''];
    if (!outcome) {
      throw unprocessable(ERROR_CODES.PAYMENT_METHOD_INVALID, 'Unknown sandbox card token', { accepted: Object.keys(SANDBOX_TOKENS) });
    }
    return outcome(`sandbox_${randomUUID()}`);
  }
}
