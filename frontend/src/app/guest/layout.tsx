import type { ReactNode } from 'react';
import { GuestGate } from '@/components/layout/guest-gate';
import { GuestShell } from '@/components/layout/guest-shell';

export default function GuestLayout({ children }: { children: ReactNode }) {
  return (
    <GuestGate>
      <GuestShell>{children}</GuestShell>
    </GuestGate>
  );
}
