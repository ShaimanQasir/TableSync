import type { ReactNode } from 'react';
import { StaffGate } from '@/components/layout/staff-gate';
import { StaffShell } from '@/components/layout/staff-shell';

export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <StaffGate>
      <StaffShell>{children}</StaffShell>
    </StaffGate>
  );
}
