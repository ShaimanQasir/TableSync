import { ROUTES } from '@/config/routes';
import { env } from '@/config/env';

/** The screens each audience may need offline, saved in the background once they sit down or sign in. */
const OFFLINE_SCREENS = {
  guest: [...Object.values(ROUTES.guest), ROUTES.scan],
  staff: [...Object.values(ROUTES.staff), ROUTES.login],
} as const;

/**
 * Service workers only run in a secure context (HTTPS, or localhost), and in development they would serve stale code,
 * so they are used in production builds only.
 */
export const offlineSupported = (): boolean =>
  typeof window !== 'undefined' && process.env.NODE_ENV === 'production' && window.isSecureContext && 'serviceWorker' in navigator;

/** Registers the worker for this build. Resolves to null where offline support is not available. */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!offlineSupported()) return null;
  return navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(env.buildId)}`, { scope: '/', updateViaCache: 'none' });
}

/** Asks the worker to save the screens of one audience. Harmless to call repeatedly or without a worker. */
export function warmOfflineCache(audience: keyof typeof OFFLINE_SCREENS): void {
  if (!offlineSupported()) return;
  void navigator.serviceWorker.ready.then((registration) => registration.active?.postMessage({ type: 'WARM', paths: OFFLINE_SCREENS[audience] }));
}

/** Lets a waiting new version take over; the page reloads once it has (see AppUpdates). */
export const activateUpdate = (registration: ServiceWorkerRegistration): void => registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
