import Link from 'next/link';
import { cn } from '@/lib/utils';

/** The wordmark in spaced capitals. `compact` shortens it to the initials where a screen has little room. */
export function Logo({ href = '/', className, compact = false }: { href?: string; className?: string; compact?: boolean }) {
  return (
    <Link href={href} aria-label="TableSync" className={cn('inline-flex min-h-9 items-center font-heading uppercase', compact ? 'text-base tracking-[0.2em]' : 'text-[17px] tracking-[0.36em]', className)}>
      {compact ? 'TS' : 'TableSync'}
    </Link>
  );
}
