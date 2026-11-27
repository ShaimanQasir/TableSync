import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A phone drawn around an illustration of a guest screen. The inside is laid out for 288 x 608 pixels, so resize it with `zoom`.
 * Nothing inside can be used: screen readers hear only the label.
 */
export function PhoneFrame({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="img" aria-label={label} className={cn('h-[626px] w-[306px] shrink-0 rounded-[46px] border border-[#5d574e] bg-[#1b1916] p-2 text-left shadow-[0_40px_90px_rgba(0,0,0,0.65)]', className)}>
      <div aria-hidden className="relative h-full overflow-hidden rounded-[38px] bg-[#0f0d0b]">
        {children}
      </div>
    </div>
  );
}
