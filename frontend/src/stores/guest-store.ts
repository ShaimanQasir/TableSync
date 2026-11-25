import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { GuestJoin } from '@/api';

/** What the phone remembers about this visit: who the guest is, which table, and the 12-hour guest token. */
interface GuestState {
  /** One id per phone, generated once. It keeps the guest's seat if they re-scan the QR code. */
  deviceUuid: string | null;
  displayName: string;
  token: string | null;
  join: Omit<GuestJoin, 'token'> | null;
  /** Where to send the guest when the session ends, so they can scan again. */
  lastEntryPath: string | null;
  ensureDeviceUuid: () => string;
  start: (join: GuestJoin, displayName: string, entryPath: string) => void;
  end: () => void;
}

export const useGuestStore = create<GuestState>()(
  persist(
    (set, get) => ({
      deviceUuid: null,
      displayName: '',
      token: null,
      join: null,
      lastEntryPath: null,
      ensureDeviceUuid: () => {
        const existing = get().deviceUuid;
        if (existing) return existing;
        const created = crypto.randomUUID();
        set({ deviceUuid: created });
        return created;
      },
      start: ({ token, ...join }, displayName, lastEntryPath) => set({ token, join, displayName, lastEntryPath }),
      end: () => set({ token: null, join: null }),
    }),
    { name: 'tablesync-guest', storage: createJSONStorage(() => localStorage) },
  ),
);
