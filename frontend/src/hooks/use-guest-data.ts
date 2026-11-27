'use client';

import { useQuery } from '@tanstack/react-query';
import { guestApi, publicApi } from '@/api';
import { useAction } from '@/hooks/use-action';
import { keys } from '@/hooks/query-keys';
import { useGuestStore } from '@/stores/guest-store';

export const useReference = () => useQuery({ queryKey: keys.reference, queryFn: publicApi.reference, staleTime: 60 * 60_000 });

/** A table that waits for a waiter (code mode, not opened yet) is looked at again every few seconds. */
export const useTableLanding = (qrToken: string) =>
  useQuery({
    queryKey: keys.landing(qrToken),
    queryFn: () => publicApi.table(qrToken),
    retry: false,
    refetchInterval: ({ state }) => (state.data && !state.data.branch.selfOpenSessions && !state.data.sessionOpen ? 5000 : false),
  });

export function useMenu() {
  const join = useGuestStore((s) => s.join);
  return useQuery({
    queryKey: keys.menu(join?.restaurant.slug ?? '', join?.branch.id ?? ''),
    queryFn: () => publicApi.menu(join!.restaurant.slug, join!.branch.id),
    enabled: join !== null,
  });
}

export const useGuestSession = () => useQuery({ queryKey: keys.guest.session, queryFn: guestApi.session });
export const useGuestOrders = (scope: 'mine' | 'table') => useQuery({ queryKey: [...keys.guest.orders, scope], queryFn: () => guestApi.orders(scope), refetchInterval: 30_000 });
export const useGuestCalls = () => useQuery({ queryKey: keys.guest.calls, queryFn: guestApi.calls, refetchInterval: 5000 });
export const useServiceItems = () => useQuery({ queryKey: keys.guest.serviceItems, queryFn: guestApi.serviceItems });
export const useGuestBills = () => useQuery({ queryKey: keys.guest.bills, queryFn: guestApi.bills, refetchInterval: 30_000 });

export const useSavePreferences = () => useAction(guestApi.savePreferences, [keys.guest.session]);
export const useCancelOrder = () => useAction(guestApi.cancelOrder, [keys.guest.orders]);
export const useCallStaff = () => useAction(guestApi.callStaff, [keys.guest.calls, keys.guest.serviceItems]);
export const useClaimShares = () => useAction((v: { billId: string; claims: { orderItemId: string; weight: number }[] }) => guestApi.claimShares(v.billId, { claims: v.claims }), [keys.guest.bills]);
export const useSubmitReview = () => useAction(guestApi.review);
export const useEmailReceipt = () => useAction((v: { billId: string; email: string }) => guestApi.emailReceipt(v.billId, v.email));
export const useRecommend = () => useAction(guestApi.recommend);
