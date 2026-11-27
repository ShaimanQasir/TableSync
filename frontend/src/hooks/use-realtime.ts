'use client';

import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { SOCKET_EVENTS } from '@tablesync/contracts';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ROUTES } from '@/config/routes';
import { env } from '@/config/env';
import { connectRealtime } from '@/realtime/socket';

const STAFF_REFRESH: Record<string, string[]> = {
  [SOCKET_EVENTS.ORDER_SUBMITTED]: ['inbox', 'floor'],
  [SOCKET_EVENTS.ORDER_DECIDED]: ['inbox', 'floor', 'kds'],
  [SOCKET_EVENTS.ITEM_STATE_CHANGED]: ['inbox', 'floor', 'kds'],
  [SOCKET_EVENTS.KDS_ITEM_ADDED]: ['kds'],
  [SOCKET_EVENTS.KDS_ITEM_STATE_CHANGED]: ['kds', 'inbox'],
  [SOCKET_EVENTS.CALL_CREATED]: ['calls', 'floor'],
  [SOCKET_EVENTS.CALL_UPDATED]: ['calls', 'floor'],
  [SOCKET_EVENTS.TABLE_STATUS_CHANGED]: ['floor', 'session', 'qr-cards'],
  [SOCKET_EVENTS.STOCKOUT_CHANGED]: ['stockouts', 'kds', 'menu'],
  [SOCKET_EVENTS.MENU_UPDATED]: ['dishes', 'categories', 'ingredients', 'stations', 'menu'],
  [SOCKET_EVENTS.BILL_UPDATED]: ['bill', 'floor'],
  [SOCKET_EVENTS.PAYMENT_UPDATED]: ['bill', 'floor'],
};

const GUEST_REFRESH: Record<string, string[]> = {
  [SOCKET_EVENTS.ORDER_DECIDED]: ['guest'],
  [SOCKET_EVENTS.ITEM_STATE_CHANGED]: ['guest'],
  [SOCKET_EVENTS.CALL_UPDATED]: ['guest'],
  [SOCKET_EVENTS.TABLE_STATUS_CHANGED]: ['guest'],
  [SOCKET_EVENTS.MENU_UPDATED]: ['menu'],
  [SOCKET_EVENTS.STOCKOUT_CHANGED]: ['menu'],
  [SOCKET_EVENTS.BILL_UPDATED]: ['guest'],
  [SOCKET_EVENTS.PAYMENT_UPDATED]: ['guest'],
};

/** Keeps every cached list in step with the server: a socket event refreshes the lists it affects, on this and every other device. */
export function useRealtime(token: string | null, audience: 'staff' | 'guest'): void {
  const queryClient = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    if (!token) return;
    const table = audience === 'staff' ? STAFF_REFRESH : GUEST_REFRESH;
    const refresh = (roots: string[]) => roots.forEach((root) => void queryClient.invalidateQueries({ queryKey: [root] as QueryKey }));
    return connectRealtime({
      url: env.socketUrl,
      token,
      onEvent: (event) => {
        refresh(table[event] ?? []);
        if (audience === 'staff' && event === SOCKET_EVENTS.CALL_CREATED) {
          toast.info('A table needs service', { duration: 15000, action: { label: 'View requests', onClick: () => router.push(ROUTES.staff.calls) } });
        }
      },
      onReconnect: () => void queryClient.invalidateQueries(),
    });
  }, [token, audience, queryClient, router]);
}
