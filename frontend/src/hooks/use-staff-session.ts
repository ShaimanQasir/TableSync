'use client';

import { useEffect, useState } from 'react';
import { authApi, isApiError, refreshStaffToken } from '@/api';
import { useAuthStore } from '@/stores/auth-store';

/** While the server cannot be reached, how often to try again (the server may be down while the Wi-Fi is fine). */
const RETRY_EVERY_MS = 5000;

/**
 * After a page load the access token is gone (it lives only in memory), so exchange the httpOnly refresh cookie for a new one
 * and load the profile. The result lands in the auth store and the staff pages react to `status`.
 * When the server cannot be reached the person is not signed out: the hook reports `unreachable` and keeps trying, at once
 * when the device comes back online and every few seconds otherwise.
 */
export function useRestoreStaffSession(): { unreachable: boolean } {
  const status = useAuthStore((s) => s.status);
  const [unreachable, setUnreachable] = useState(false);

  useEffect(() => {
    if (status !== 'unknown') return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const restore = async () => {
      clearTimeout(timer);
      const { signIn, markAnonymous } = useAuthStore.getState();
      try {
        const token = await refreshStaffToken();
        if (cancelled) return;
        if (!token) return markAnonymous();
        const user = await authApi.me();
        if (!cancelled) signIn(user, token);
      } catch (error) {
        if (cancelled) return;
        if (!isApiError(error) || !error.retryable) return markAnonymous();
        setUnreachable(true);
        timer = setTimeout(() => void restore(), RETRY_EVERY_MS);
      }
    };
    const onOnline = () => void restore();

    void restore();
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('online', onOnline);
    };
  }, [status]);

  return { unreachable: status === 'unknown' && unreachable };
}
