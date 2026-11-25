import { useEffect, useState } from 'react';
import type { StoreApi, UseBoundStore } from 'zustand';

type PersistedStore = UseBoundStore<StoreApi<unknown>> & {
  persist: { hasHydrated: () => boolean; onFinishHydration: (callback: () => void) => () => void };
};

/** False on the server and on the first client render, true once the persisted (localStorage) state has loaded. Avoids hydration mismatches. */
export function useHydrated(store: PersistedStore): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const done = () => setHydrated(true);
    if (store.persist.hasHydrated()) done();
    return store.persist.onFinishHydration(done);
  }, [store]);
  return hydrated;
}
