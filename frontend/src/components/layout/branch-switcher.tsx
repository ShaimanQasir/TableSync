'use client';

import { Check, ChevronsUpDown, Store } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useAuthStore } from '@/stores/auth-store';

/** Picks the restaurant and branch every staff screen is about. Hidden when there is nothing to choose. */
export function BranchSwitcher() {
  const { user, restaurantId, restaurant, branches, branchId } = useStaffContext();
  const selectBranch = useAuthStore((s) => s.selectBranch);
  const selectRestaurant = useAuthStore((s) => s.selectRestaurant);
  const current = branches.find((b) => b.id === branchId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className="h-10 max-w-60 gap-2" />}>
        <Store className="text-primary" />
        <span className="truncate">{restaurant?.name ?? 'Restaurant'}{current ? ` · ${current.name}` : ''}</span>
        <ChevronsUpDown className="ml-auto size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {(user?.memberships.length ?? 0) > 1 && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel>Restaurant</DropdownMenuLabel>
              {user?.memberships.map(({ restaurant: r }) => (
                <DropdownMenuItem key={r.id} onClick={() => selectRestaurant(r.id)}>
                  {r.name} {r.id === restaurantId && <Check className="ml-auto" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuGroup>
          <DropdownMenuLabel>Branch</DropdownMenuLabel>
          {branches.map((b) => (
            <DropdownMenuItem key={b.id} onClick={() => selectBranch(b.id)}>
              {b.name} {b.id === branchId && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
