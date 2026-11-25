import type { MemberRole } from '@tablesync/contracts';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { StaffUser } from '@/api';

/**
 * `unknown` until the first refresh attempt finishes after a page load, so pages do not flash the login screen.
 * `anonymous` means the session ended on its own (expired or revoked); `signed-out` means the person chose to leave.
 */
type AuthStatus = 'unknown' | 'authenticated' | 'anonymous' | 'signed-out';

interface AuthState {
  status: AuthStatus;
  user: StaffUser | null;
  /** Kept in memory only (never in storage); a reload gets a new one from the httpOnly refresh cookie. */
  accessToken: string | null;
  activeRestaurantId: string | null;
  activeBranchId: string | null;
  signIn: (user: StaffUser, accessToken: string) => void;
  setUser: (user: StaffUser) => void;
  setAccessToken: (token: string | null) => void;
  signOut: () => void;
  markAnonymous: () => void;
  selectRestaurant: (restaurantId: string) => void;
  selectBranch: (branchId: string) => void;
}

const firstRestaurant = (user: StaffUser, preferred: string | null): string | null =>
  user.memberships.find((m) => m.restaurant.id === preferred)?.restaurant.id ?? user.memberships[0]?.restaurant.id ?? null;

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      status: 'unknown',
      user: null,
      accessToken: null,
      activeRestaurantId: null,
      activeBranchId: null,
      signIn: (user, accessToken) =>
        set({ status: 'authenticated', user, accessToken, activeRestaurantId: firstRestaurant(user, get().activeRestaurantId) }),
      setUser: (user) => set({ user, activeRestaurantId: firstRestaurant(user, get().activeRestaurantId) }),
      setAccessToken: (accessToken) => set(accessToken ? { accessToken } : { accessToken: null, status: 'anonymous', user: null }),
      signOut: () => set({ status: 'signed-out', user: null, accessToken: null, activeBranchId: null }),
      markAnonymous: () => set({ status: 'anonymous', user: null, accessToken: null }),
      selectRestaurant: (activeRestaurantId) => set({ activeRestaurantId, activeBranchId: null }),
      selectBranch: (activeBranchId) => set({ activeBranchId }),
    }),
    {
      name: 'tablesync-staff',
      storage: createJSONStorage(() => localStorage),
      partialize: ({ activeRestaurantId, activeBranchId }) => ({ activeRestaurantId, activeBranchId }),
    },
  ),
);

/** The signed-in person's role at the restaurant they are currently working in. */
export const selectActiveRole = (state: AuthState): MemberRole | null =>
  state.user?.memberships.find((m) => m.restaurant.id === state.activeRestaurantId)?.role ?? null;
