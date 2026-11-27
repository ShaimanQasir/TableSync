'use client';

import { useQuery } from '@tanstack/react-query';
import { adminApi, billingApi, callsApi, floorApi, kitchenApi, ordersApi, publicApi, type AreaInput, type CreateTableInput, type UpdateTableInput } from '@/api';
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
  useQuery({
    queryKey: [...keys.calls(branchId ?? ''), state],
    queryFn: async () => {
      const page = await callsApi.inbox(branchId as string, state);
      // Every open request stays visible, including during a busy service.
      while (state === 'open' && page.nextCursor) {
        const next = await callsApi.inbox(branchId as string, state, page.nextCursor);
        page.items.push(...next.items);
        page.nextCursor = next.nextCursor;
      }
      return page;
    },
    enabled: branchId !== null, refetchInterval: 5000,
  });

export const useStockouts = (branchId: string | null) =>
  useQuery({ queryKey: keys.stockouts(branchId ?? ''), queryFn: () => kitchenApi.stockouts(branchId as string), enabled: branchId !== null });

/** The menu of one branch as guests see it; every role may read it. */
export const useBranchMenu = (slug: string, branchId: string) => useQuery({ queryKey: keys.menu(slug, branchId), queryFn: () => publicApi.menu(slug, branchId) });

export const useSessionDetail = (sessionId: string | null) =>
  useQuery({ queryKey: keys.session(sessionId ?? ''), queryFn: () => floorApi.session(sessionId as string), enabled: sessionId !== null });

export const useBill = (billId: string | null) =>
  useQuery({ queryKey: keys.bill(billId ?? ''), queryFn: () => billingApi.get(billId as string), enabled: billId !== null });

export const useMembers = (restaurantId: string | null) =>
  useQuery({ queryKey: keys.members(restaurantId ?? ''), queryFn: () => adminApi.members(restaurantId as string), enabled: restaurantId !== null });

export const useQrCards = (branchId: string | null, enabled: boolean) =>
  useQuery({ queryKey: keys.qrCards(branchId ?? ''), queryFn: () => adminApi.qrCards(branchId as string), enabled: enabled && branchId !== null });

export const useTableQr = (tableId: string | null) =>
  useQuery({ queryKey: keys.tableQr(tableId ?? ''), queryFn: () => floorApi.tableQr(tableId as string), enabled: tableId !== null });

export const useSetSelfOpen = (branchId: string, restaurantId: string) =>
  useAction((selfOpen: boolean) => adminApi.setSelfOpen(branchId, selfOpen), [keys.restaurant(restaurantId)]);

/** A new code for one table; its picture and the printable cards are reloaded. */
export const useReplaceQr = (tableId: string) => useAction(() => floorApi.replaceQr(tableId), [keys.tableQr(tableId), ['qr-cards']]);

/** Managing the floor: every change refreshes the floor and the printable cards. */
export function useFloorAdmin(branchId: string) {
  const refresh = [keys.floor(branchId), keys.qrCards(branchId)];
  return {
    createArea: useAction((body: AreaInput) => floorApi.createArea(branchId, body), refresh),
    renameArea: useAction((v: { areaId: string; name: string }) => floorApi.renameArea(v.areaId, v.name), refresh),
    removeArea: useAction(floorApi.removeArea, refresh),
    createTable: useAction((v: { areaId: string; body: CreateTableInput }) => floorApi.createTable(v.areaId, v.body), refresh),
    updateTable: useAction((v: { tableId: string; body: UpdateTableInput }) => floorApi.updateTable(v.tableId, v.body), refresh),
    removeTable: useAction(floorApi.removeTable, refresh),
  };
}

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
  resolve: useAction(callsApi.resolve, [keys.calls(branchId), keys.floor(branchId), ['bill']]),
});

export const useStockoutActions = (branchId: string) => ({
  markSoldOut: useAction((dishId: string) => kitchenApi.markSoldOut(branchId, dishId), [keys.stockouts(branchId), keys.kds(branchId), ['menu']]),
  restock: useAction((dishId: string) => kitchenApi.restock(branchId, dishId), [keys.stockouts(branchId), ['menu']]),
});
