'use client';

import { KeyRound, ScanLine } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useSetSelfOpen } from '@/hooks/use-staff-data';

/** How guests get in at this branch: by scanning alone, or by scanning and typing the waiter's code. */
export function GuestAccess() {
  const { branch, branchId, restaurantId } = useStaffContext();
  const change = useSetSelfOpen(branchId ?? '', restaurantId ?? '');
  if (!branch) return null;
  const needsCode = !branch.selfOpenSessions;
  const Icon = needsCode ? KeyRound : ScanLine;

  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span>
          <div>
            <p className="font-medium">Ask guests for a table code</p>
            <p className="text-sm text-muted-foreground">
              {needsCode ? 'A waiter opens the table and gives guests a 6-character code.' : 'Off: scanning a table’s QR code opens its menu straight away. Orders still wait for approval unless auto-approval is on.'}
            </p>
          </div>
        </div>
        <Switch checked={needsCode} disabled={change.isPending} aria-label="Ask guests for a table code" onCheckedChange={(checked) => change.mutate(!checked)} />
      </CardContent>
    </Card>
  );
}
