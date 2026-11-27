'use client';

import { ToneBadge } from '@/components/shared/status-badge';
import { Switch } from '@/components/ui/switch';
import { useStockoutActions } from '@/hooks/use-staff-data';

/** On while the branch can serve the dish. Switching it off takes it off the guests' menu straight away. */
export function AvailabilitySwitch({ branchId, dishId, name, soldOut }: { branchId: string; dishId: string; name: string; soldOut: boolean }) {
  const { markSoldOut, restock } = useStockoutActions(branchId);
  return (
    <div className="flex items-center gap-2">
      {soldOut && <ToneBadge tone="danger">Sold out</ToneBadge>}
      <Switch
        checked={!soldOut}
        disabled={markSoldOut.isPending || restock.isPending}
        aria-label={`${name} available`}
        onCheckedChange={(available) => (available ? restock.mutate(dishId) : markSoldOut.mutate(dishId))}
      />
    </div>
  );
}
