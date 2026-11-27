import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { GuestJoin } from '@/api';

/** What this phone remembers about its owner, filled in automatically at every table they scan. */
export interface GuestProfile {
  displayName?: string;
  /** `undefined` until the guest has answered the allergy question; an empty list means "none". */
  allergens?: string[];
  diets?: string[];
}

/** What the phone remembers about this visit: who the guest is, which table, and the 12-hour guest token. */
interface GuestState {
  /** One id per phone, generated once. It keeps the guest's seat if they re-scan the QR code. */
  deviceUuid: string | null;
  profile: GuestProfile;
  token: string | null;
  join: Omit<GuestJoin, 'token'> | null;
  /** The table of the latest visit, kept after the visit ends (see `useTableEntry`). */
  lastTableId: string | null;
  /** Set by the in-app scanner just before it opens a table: a deliberate scan. Never saved. */
  scannedPath: string | null;
  ensureDeviceUuid: () => string;
  start: (join: GuestJoin) => void;
  end: () => void;
  saveProfile: (profile: GuestProfile) => void;
  markScanned: (path: string | null) => void;
}

export const useGuestStore = create<GuestState>()(
  persist(
    (set, get) => ({
      deviceUuid: null,
      profile: {},
      token: null,
      join: null,
      lastTableId: null,
      scannedPath: null,
      ensureDeviceUuid: () => {
        const existing = get().deviceUuid;
        if (existing) return existing;
        const created = crypto.randomUUID();
        set({ deviceUuid: created });
        return created;
      },
      start: ({ token, ...join }) => set({ token, join, lastTableId: join.table.id }),
      end: () => set({ token: null, join: null }),
      saveProfile: (profile) => set((state) => ({ profile: { ...state.profile, ...profile } })),
      markScanned: (scannedPath) => set({ scannedPath }),
    }),
    {
      name: 'tablesync-guest',
      storage: createJSONStorage(() => localStorage),
      partialize: ({ deviceUuid, profile, token, join, lastTableId }) => ({ deviceUuid, profile, token, join, lastTableId }),
    },
  ),
);
