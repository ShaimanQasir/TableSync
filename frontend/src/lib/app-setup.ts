import { configureApi } from '@/api';
import { env } from '@/config/env';
import { GUEST_COOKIE, STAFF_COOKIE, writeMarker } from '@/config/session-cookies';
import { notify } from '@/lib/notify';
import { warmOfflineCache } from '@/lib/pwa';
import { getQueryClient } from '@/lib/query-client';
import { selectActiveRole, useAuthStore } from '@/stores/auth-store';
import { useGuestStore } from '@/stores/guest-store';

let ready = false;

/** Connects the framework-free API client to this app's stores and toasts, and mirrors sign-in state into the proxy's marker cookies. Runs once. */
export function setupApp(): void {
  if (ready) return;
  ready = true;

  configureApi({
    baseUrl: env.apiBaseUrl,
    getStaffToken: () => useAuthStore.getState().accessToken,
    setStaffToken: (token) => useAuthStore.getState().setAccessToken(token),
    getGuestToken: () => useGuestStore.getState().token,
    onStaffSessionEnded: () => useAuthStore.getState().markAnonymous(),
    onGuestSessionEnded: () => useGuestStore.getState().end(),
    onSuccess: notify.success,
    onError: notify.error,
  });

  const syncStaffCookie = () => {
    const state = useAuthStore.getState();
    writeMarker(STAFF_COOKIE, state.status === 'authenticated' ? selectActiveRole(state) : null);
  };
  useAuthStore.subscribe(syncStaffCookie);
  useGuestStore.subscribe((state) => writeMarker(GUEST_COOKIE, state.token ? '1' : null));

  // A visit that ends takes its saved data with it; signing in or sitting down makes the screens of that person work offline.
  useGuestStore.subscribe((state, previous) => {
    if (previous.token && !state.token) getQueryClient().removeQueries({ queryKey: ['guest'] });
    if (!previous.token && state.token) warmOfflineCache('guest');
  });
  useAuthStore.subscribe((state, previous) => {
    if (previous.status !== 'authenticated' && state.status === 'authenticated') warmOfflineCache('staff');
  });
}
