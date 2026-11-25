'use client';

import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/api';
import { keys } from '@/hooks/query-keys';
import { selectActiveRole, useAuthStore } from '@/stores/auth-store';

/** Who is working where: the signed-in user, their role, the restaurant and the branch every staff screen is scoped to. */
export function useStaffContext() {
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore(selectActiveRole);
  const restaurantId = useAuthStore((s) => s.activeRestaurantId);
  const storedBranchId = useAuthStore((s) => s.activeBranchId);

  const restaurant = useQuery({
    queryKey: keys.restaurant(restaurantId ?? ''),
    queryFn: () => adminApi.restaurant(restaurantId as string),
    enabled: restaurantId !== null,
    staleTime: 5 * 60_000,
  });

  const branches = (restaurant.data?.branches ?? []).filter((b) => b.archivedAt === null);
  const branch = branches.find((b) => b.id === storedBranchId) ?? branches[0] ?? null;

  return { user, role, restaurantId, restaurant: restaurant.data ?? null, branches, branch, branchId: branch?.id ?? null, isLoading: restaurant.isLoading };
}
