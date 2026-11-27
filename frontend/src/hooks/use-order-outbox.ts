'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ERROR_CODES } from '@tablesync/contracts';
import { useEffect } from 'react';
import { guestApi, isApiError, type ApiError } from '@/api';
import { keys } from '@/hooks/query-keys';
import { notify } from '@/lib/notify';
import { useCartStore, type PendingOrder } from '@/stores/cart-store';
import { useGuestStore } from '@/stores/guest-store';

/** Waits between retries while the server cannot be reached, in seconds. The last one repeats. */
const RETRY_DELAYS_SEC = [2, 5, 10, 20, 30];

const bodyOf = (order: PendingOrder) => ({
  clientUuid: order.clientUuid,
  note: order.note,
  items: order.lines.map((l) => ({
    dishId: l.dishId,
    quantity: l.quantity,
    note: l.note,
    omissions: l.omissions.map((o) => o.id),
    expectedUnitPriceMinor: l.priceMinor,
  })),
});

const detail = <T,>(error: ApiError, key: string): T | undefined => (error.details[0] as Record<string, T> | undefined)?.[key];

/** What the guest is told when the restaurant refuses an order for one of these reasons. */
const REFUSALS: Partial<Record<string, string>> = {
  [ERROR_CODES.ITEM_UNAVAILABLE]: 'A dish in your order is no longer available. Remove it, then send the order again.',
  [ERROR_CODES.PRICE_CHANGED]: 'Some prices have changed. Please check your order and send it again.',
};

/**
 * Delivers the order outbox (see `stores/cart-store.ts`). Mount once, in the guest shell.
 *
 * Orders leave the cart at once, online or not, and this sends them oldest first. While the server cannot be reached it
 * retries with growing pauses, and immediately when the connection returns or the app is reopened. Every repeat carries the same
 * `clientUuid`, so an order is created at most once. A definite refusal (sold out, new price, visit over) puts the dishes
 * back in the cart with the reason; nothing is ever changed or dropped without telling the guest.
 */
export function useOrderOutbox(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let busy = false;
    let stopped = false;

    const retryLater = (seconds: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), seconds * 1000);
    };

    const handleFailure = (order: PendingOrder, error: unknown) => {
      const cart = useCartStore.getState();
      if (!isApiError(error)) return retryLater(RETRY_DELAYS_SEC[0]);
      if (error.code === ERROR_CODES.RATE_LIMITED) return retryLater(error.retryAfterSec ?? RETRY_DELAYS_SEC.at(-1)!);
      if (error.retryable) {
        const delay = RETRY_DELAYS_SEC[Math.min(failures, RETRY_DELAYS_SEC.length - 1)];
        failures += 1;
        return retryLater(delay);
      }
      if (error.status === 401 || error.code === ERROR_CODES.SESSION_CLOSED) {
        const ended = 'Your visit at this table has ended, so the order was not sent. Please ask a waiter.';
        cart.discard([order.clientUuid], ended);
        return notify.alert(ended);
      }
      const message = REFUSALS[error.code] ?? error.message;
      cart.refuse(order.clientUuid, message, {
        unavailable: error.code === ERROR_CODES.ITEM_UNAVAILABLE ? detail<string[]>(error, 'dishIds') : undefined,
        prices: error.code === ERROR_CODES.PRICE_CHANGED ? detail<{ dishId: string; unitPriceMinor: number }[]>(error, 'prices') : undefined,
      });
      notify.alert(message);
    };

    async function flush(): Promise<void> {
      if (busy || stopped) return;
      const { outbox, discard, markAttempted, confirm } = useCartStore.getState();
      const { join, token } = useGuestStore.getState();
      if (outbox.length === 0 || !join || !token) return;

      const stale = outbox.filter((o) => o.sessionId !== join.session.id).map((o) => o.clientUuid);
      if (stale.length > 0) discard(stale, 'An order from an earlier visit was not sent.');
      const next = useCartStore.getState().outbox[0];
      // Offline: the "online" event below resumes delivery.
      if (!next || !navigator.onLine) return;

      busy = true;
      markAttempted(next.clientUuid);
      try {
        await guestApi.submitOrder(bodyOf(next));
        failures = 0;
        confirm(next.clientUuid);
        notify.success('Order sent to the restaurant');
        void queryClient.invalidateQueries({ queryKey: keys.guest.orders });
      } catch (error) {
        handleFailure(next, error);
        return;
      } finally {
        busy = false;
      }
      void flush();
    }

    const resume = () => {
      failures = 0;
      clearTimeout(timer);
      void flush();
    };
    const onVisible = () => document.visibilityState === 'visible' && resume();

    void flush();
    // A newly queued order (this tab) or a restored outbox starts a delivery straight away.
    const unsubscribe = useCartStore.subscribe((state, previous) => {
      if (state.outbox.length > previous.outbox.length) void flush();
    });
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [queryClient]);
}
