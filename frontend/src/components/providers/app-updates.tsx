'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { activateUpdate, registerServiceWorker } from '@/lib/pwa';

/** How often an open app checks for a new version (a kitchen screen may stay open for days). */
const CHECK_EVERY_MS = 30 * 60_000;

/**
 * Registers the offline worker and offers a new version when one is ready. The switch happens only when the person taps
 * "Refresh", so nobody loses what they were typing; the reload follows once the new version is in control.
 */
export function AppUpdates() {
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    let reloading = false;
    const hadController = Boolean(navigator.serviceWorker?.controller);

    const offer = (registration: ServiceWorkerRegistration) =>
      toast.info('A new version of TableSync is ready.', {
        id: 'app-update',
        duration: Infinity,
        action: { label: 'Refresh', onClick: () => activateUpdate(registration) },
      });

    const onControllerChange = () => {
      // The very first install takes control without a reload; only a replaced version needs one.
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    };

    void registerServiceWorker()
      .then((registration) => {
        if (!registration) return;
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
        if (registration.waiting && navigator.serviceWorker.controller) offer(registration);
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          installing?.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) offer(registration);
          });
        });
        interval = setInterval(() => void registration.update().catch(() => undefined), CHECK_EVERY_MS);
      })
      .catch(() => undefined); // No offline support is never an error for the person using the app.

    return () => {
      clearInterval(interval);
      navigator.serviceWorker?.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);
  return null;
}
