'use client';

import { useQuery } from '@tanstack/react-query';
import { adminApi, billingApi, callsApi, floorApi, kitchenApi, ordersApi } from '@/api';
import { keys } from '@/hooks/query-keys';
import { useAction } from '@/hooks/use-action';

/** Boards refresh themselves through the realtime socket; the interval is only a safety net if the socket is down. */
const SAFETY_NET_MS = 30_000;

export const useFloor = (branchId: string | null) =>
  useQuery({ queryKey: keys.floor(branchId ?? ''), queryFn: () => floorApi.floor(branchId as string), enabled: branchId !== null, refetchInterval: SAFETY_NET_MS });

export const useOrderInbox = (branchId: string | null, state: 'pending' | 'all') =>
  useQuery({ queryKey: [...keys.inbox(branchId ?? ''), state], queryFn: () => ordersApi.inbox(branchId as string, state), enabled: branchId !== null, refetchInterval: SAFETY_NET_MS });

export const useKitchenBoard = (branchId: string | null) =>
  useQuery({ queryKey: keys.kds(branchId ?? ''), queryFn: () => kitchenApi.board(branchId as string), enabled: branchId !== null, refetchInterval: SAFETY_NET_MS });

export const useCallInbox = (branchId: string | null, state: 'open' | 'all') =>
  useQuery({ queryKey: [...keys.calls(branchId ?? ''), state], queryFn: () => callsApi.inbox(branchId as string, state), enabled: branchId !== null, refetchInterval: SAFETY_NET_MS });

export const useStockouts = (branchId: string | null) =>
  useQuery({ queryKey: keys.stockouts(branchId ?? ''), queryFn: () => kitchenApi.stockouts(branchId as string), enabled: branchId !== null });

export const useSessionDetail = (sessionId: string | null) =>
  useQuery({ queryKey: keys.session(sessionId ?? ''), queryFn: () => floorApi.session(sessionId as string), enabled: sessionId !== null });

export const useBill = (billId: string | null) =>
  useQuery({ queryKey: keys.bill(billId ?? ''), queryFn: () => billingApi.get(billId as string), enabled: billId !== null });

export const useMembers = (restaurantId: string | null) =>
  useQuery({ queryKey: keys.members(restaurantId ?? ''), queryFn: () => adminApi.members(restaurantId as string), enabled: restaurantId !== null });

export const useDishes = (restaurantId: string | null) =>
  useQuery({ queryKey: keys.dishes(restaurantId ?? ''), queryFn: () => adminApi.dishes(restaurantId as string), enabled: restaurantId !== null });

export const useQrCards = (branchId: string | null) =>
  useQuery({ queryKey: keys.qrCards(branchId ?? ''), queryFn: () => adminApi.qrCards(branchId as string), enabled: branchId !== null });

export const useReports = (restaurantId: string | null, from: string, to: string) =>
  useQuery({
    queryKey: [...keys.reports(restaurantId ?? ''), from, to],
    queryFn: async () => {
      const [sales, best] = await Promise.all([adminApi.sales(restaurantId as string, from, to), adminApi.bestSellers(restaurantId as string, from, to)]);
      return { sales, best };
    },
    enabled: restaurantId !== null,
  });

/** Actions refresh the boards they change; realtime does the same for other devices. */
export const useOrderActions = (branchId: string) => ({
  approve: useAction(ordersApi.approve, [keys.inbox(branchId), keys.floor(branchId), keys.kds(branchId)]),
  reject: useAction((v: { orderId: string; reason: string }) => ordersApi.reject(v.orderId, v.reason), [keys.inbox(branchId), keys.floor(branchId)]),
  served: useAction(ordersApi.served, [keys.inbox(branchId), keys.floor(branchId)]),
});

export const useKitchenActions = (branchId: string) => ({
  start: useAction(kitchenApi.start, [keys.kds(branchId)]),
  ready: useAction(kitchenApi.ready, [keys.kds(branchId), keys.floor(branchId)]),
});

export const useCallActions = (branchId: string) => ({
  claim: useAction(callsApi.claim, [keys.calls(branchId)]),
  resolve: useAction(callsApi.resolve, [keys.calls(branchId), keys.floor(branchId)]),
});

export const useStockoutActions = (branchId: string) => ({
  markSoldOut: useAction((dishId: string) => kitchenApi.markSoldOut(branchId, dishId), [keys.stockouts(branchId), keys.kds(branchId)]),
  restock: useAction((dishId: string) => kitchenApi.restock(branchId, dishId), [keys.stockouts(branchId)]),
});
