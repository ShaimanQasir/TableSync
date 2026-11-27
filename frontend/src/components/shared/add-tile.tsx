import { Plus } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** The dashed "add one more" card at the end of a grid. */
export function AddTile({ label, className, ...props }: ComponentProps<'button'> & { label: string }) {
  return (
    <button
      type="button"
      className={cn(
        'flex min-h-44 flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed text-sm text-muted-foreground transition-colors hover:border-primary hover:bg-primary/5 hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        className,
      )}
      {...props}
    >
      <Plus className="size-7" /> {label}
    </button>
  );
}
