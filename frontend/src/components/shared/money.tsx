'use client';

import { formatMoney } from '@/lib/format';
import { useGuestStore } from '@/stores/guest-store';

/** An amount in minor units, formatted in the restaurant's currency when known. */
export function Money({ minor, currency, className }: { minor: number; currency?: string; className?: string }) {
  const guestCurrency = useGuestStore((s) => s.join?.restaurant.currencyCode);
  return <span className={className}>{formatMoney(minor, currency ?? guestCurrency ?? 'PKR')}</span>;
}
