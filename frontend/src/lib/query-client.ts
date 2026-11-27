import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { onlineManager, QueryClient, type Query } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { isApiError } from '@/api';

/** A final answer from the server (4xx) is never retried; network trouble and 5xx are, a couple of times. */
const retry = (failures: number, error: unknown): boolean => failures < 2 && isApiError(error) && error.retryable;

/** How long saved data may be shown after the last successful load. */
const SAVED_FOR_MS = 24 * 60 * 60_000;

/**
 * What is saved on the device so a guest can reopen the app without a connection: the public menu, the guest's own visit
 * (allergies, orders, bill) and the reference lists. Staff data is never saved: kitchen and floor screens are shared devices.
 */
const SAVED_ROOTS = ['menu', 'guest', 'reference'] as const;

/** Raise when the shape of saved data changes, so an old copy is dropped instead of misread. */
const SAVED_DATA_VERSION = '3';

export const createQueryClient = (): QueryClient => {
  const client = new QueryClient({
    defaultOptions: {
      // Reads wait while offline and show what is cached; they resume by themselves when the connection returns.
      queries: { staleTime: 15_000, retry, refetchOnWindowFocus: true },
      // Actions run (and fail at once) while offline: an approval or a payment must never fire minutes later by itself.
      // Orders are the exception and have their own outbox (hooks/use-order-outbox.ts).
      mutations: { retry: false, networkMode: 'always' },
    },
  });
  // Saved queries must outlive the save window in memory too, otherwise they are dropped before they can be restored.
  for (const root of SAVED_ROOTS) client.setQueryDefaults([root], { gcTime: SAVED_FOR_MS });
  return client;
};

let browserClient: QueryClient | undefined;

/** One client per browser tab (shared by the providers and by code outside React); a fresh one per server render. */
export function getQueryClient(): QueryClient {
  if (typeof window === 'undefined') return createQueryClient();
  // TanStack Query assumes "online" until the first connection event; a page opened offline must start paused instead.
  if (!browserClient) onlineManager.setOnline(navigator.onLine);
  return (browserClient ??= createQueryClient());
}

const isSaved = (query: Query): boolean => query.state.status === 'success' && (SAVED_ROOTS as readonly unknown[]).includes(query.queryKey[0]);

/** On the server there is no storage, and the persister quietly does nothing. */
export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister: createSyncStoragePersister({ storage: typeof window === 'undefined' ? undefined : window.localStorage, key: 'tablesync-cache', throttleTime: 250 }),
  maxAge: SAVED_FOR_MS,
  buster: SAVED_DATA_VERSION,
  dehydrateOptions: { shouldDehydrateQuery: isSaved },
};
