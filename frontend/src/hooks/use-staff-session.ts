'use client';

import { useEffect } from 'react';
import { authApi, refreshStaffToken } from '@/api';
import { useAuthStore } from '@/stores/auth-store';

/**
 * After a page load the access token is gone (it lives only in memory), so exchange the httpOnly refresh cookie for a new one
 * and load the profile. Runs once per load; the result lands in the auth store and the staff pages react to `status`.
 */
export function useRestoreStaffSession(): void {
  const status = useAuthStore((s) => s.status);
  useEffect(() => {
    if (status !== 'unknown') return;
    void (async () => {
      const { signIn, markAnonymous } = useAuthStore.getState();
      const token = await refreshStaffToken();
      if (!token) return markAnonymous();
      try {
        signIn(await authApi.me(), token);
      } catch {
        markAnonymous();
      }
    })();
  }, [status]);
}
