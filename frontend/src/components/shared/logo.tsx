import Link from 'next/link';
import { ROUTES } from '@/config/routes';
import { cn } from '@/lib/utils';

/** The wordmark in spaced capitals. `compact` shortens it to the initials where a screen has little room. */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <Link href={ROUTES.home} aria-label="TableSync home" className={cn('inline-flex min-h-9 items-center font-heading uppercase', compact ? 'text-base tracking-[0.2em]' : 'text-[17px] tracking-[0.36em]', className)}>
      {compact ? 'TS' : 'TableSync'}
    </Link>
  );
}
