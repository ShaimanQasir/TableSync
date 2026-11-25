'use client';

import { useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { authApi } from '@/api';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAction } from '@/hooks/use-action';
import { humanize } from '@/lib/format';
import { selectActiveRole, useAuthStore } from '@/stores/auth-store';

const initials = (name: string): string => name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();

export function UserMenu() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore(selectActiveRole);
  const logout = useAction(authApi.logout);

  if (!user) return null;
  const signOut = () =>
    logout.mutate(undefined, {
      onSettled: () => {
        useAuthStore.getState().signOut();
        queryClient.clear();
      },
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" className="h-10 gap-2 px-2" />}>
        <Avatar className="size-7">
          <AvatarFallback className="bg-primary/15 text-xs font-semibold text-primary">{initials(user.fullName)}</AvatarFallback>
        </Avatar>
        <span className="hidden text-sm font-medium sm:inline">{user.fullName}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">{user.fullName}</p>
            <p className="text-xs font-normal text-muted-foreground">{user.email}</p>
            {role && <p className="text-xs font-normal text-primary">{humanize(role)}</p>}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={signOut}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
