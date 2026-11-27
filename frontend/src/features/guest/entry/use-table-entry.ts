'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { guestApi, publicApi, type TableLanding } from '@/api';
import { ROUTES } from '@/config/routes';
import { keys } from '@/hooks/query-keys';
import { useAction } from '@/hooks/use-action';
import { useCartStore } from '@/stores/cart-store';
import { useGuestStore } from '@/stores/guest-store';

/** True when this page was opened by following a link (a phone camera does), not by reloading or going back to an old tab. */
const openedAfresh = (): boolean => {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return entry?.type !== 'reload' && entry?.type !== 'back_forward';
};

/** Joins the scanned table with everything the phone already knows, then goes to the menu. */
export function useJoinTable(qrToken: string) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const join = useAction((joinCode: string | undefined) => {
    const { ensureDeviceUuid, profile } = useGuestStore.getState();
    return publicApi.join({ qrToken, joinCode, deviceUuid: ensureDeviceUuid(), ...profile });
  });
  const { mutate } = join;
  const start = useCallback(
    (joinCode?: string) =>
      mutate(joinCode, {
        onSuccess: (result) => {
          const store = useGuestStore.getState();
          // A cart belongs to one visit; dishes chosen at an earlier table must not follow the guest.
          if (store.join?.session.id !== result.session.id) useCartStore.getState().reset();
          store.start(result);
          // Nothing cached from an earlier visit may show up in this one.
          queryClient.removeQueries({ queryKey: ['guest'] });
          router.replace(ROUTES.guest.menu);
        },
      }),
    [mutate, queryClient, router],
  );
  return { join: start, isPending: join.isPending, error: join.error };
}

/**
 * Decides what a scanned table code does:
 *   checking - this phone may still be seated here: ask the server before doing anything;
 *   joining  - the normal case: join by itself and open the menu, nothing to type;
 *   confirm  - this phone's visit at this table has ended and the page was only reloaded or reopened from history:
 *              ask for one tap, so an old browser tab can never silently seat a table;
 *   code     - the branch asks for the waiter's code;
 *   closed   - the branch asks for the code and no waiter has opened the table yet.
 * A phone that is still seated here goes straight back to its menu.
 */
export function useTableEntry(landing: TableLanding, path: string) {
  const router = useRouter();
  // Read once on arrival: joining changes the store, and the decision must not change underneath it.
  const [arrival] = useState(() => {
    const store = useGuestStore.getState();
    return {
      seatedHere: store.token !== null && store.join?.table.id === landing.table.id,
      visitedBefore: store.lastTableId === landing.table.id,
      scanned: store.scannedPath === path || openedAfresh(),
    };
  });

  const current = useQuery({ queryKey: [...keys.guest.session, 'entry'], queryFn: guestApi.session, enabled: arrival.seatedHere, retry: false, staleTime: 0, gcTime: 0 });
  const stillSeated = current.data?.session.open === true && current.data.table.id === landing.table.id;
  const checking = arrival.seatedHere && current.isLoading;

  useEffect(() => {
    useGuestStore.getState().markScanned(null);
  }, []);
  useEffect(() => {
    if (stillSeated) router.replace(ROUTES.guest.menu);
  }, [stillSeated, router]);

  if (checking || stillSeated) return 'checking';
  if (!landing.branch.selfOpenSessions) return landing.sessionOpen ? 'code' : 'closed';
  return arrival.visitedBefore && !arrival.scanned ? 'confirm' : 'joining';
}
