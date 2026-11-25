/** Every cache key in one place, so a change can invalidate exactly what it affects. */
export const keys = {
  reference: ['reference'] as const,
  menu: (slug: string, branchId: string) => ['menu', slug, branchId] as const,
  landing: (qrToken: string) => ['landing', qrToken] as const,
  guest: {
    session: ['guest', 'session'] as const,
    orders: ['guest', 'orders'] as const,
    calls: ['guest', 'calls'] as const,
    bills: ['guest', 'bills'] as const,
  },
  restaurant: (restaurantId: string) => ['restaurant', restaurantId] as const,
  floor: (branchId: string) => ['floor', branchId] as const,
  inbox: (branchId: string) => ['inbox', branchId] as const,
  kds: (branchId: string) => ['kds', branchId] as const,
  calls: (branchId: string) => ['calls', branchId] as const,
  stockouts: (branchId: string) => ['stockouts', branchId] as const,
  session: (sessionId: string) => ['session', sessionId] as const,
  bill: (billId: string) => ['bill', billId] as const,
  members: (restaurantId: string) => ['members', restaurantId] as const,
  dishes: (restaurantId: string) => ['dishes', restaurantId] as const,
  qrCards: (branchId: string) => ['qr-cards', branchId] as const,
  reports: (restaurantId: string) => ['reports', restaurantId] as const,
};
