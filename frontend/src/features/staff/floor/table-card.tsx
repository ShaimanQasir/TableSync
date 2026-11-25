import { Users } from 'lucide-react';
import { TableStatusBadge, TABLE_TONE_CLASS } from '@/components/shared/status-badge';
import { cn } from '@/lib/utils';
import type { FloorTable } from '@/api';

export function TableCard({ table, onSelect }: { table: FloorTable; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'group flex flex-col gap-3 border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        table.shape === 'ROUND' ? 'rounded-[2rem]' : 'rounded-2xl',
        table.status !== 'FREE' && 'border-primary/30',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn('grid h-10 min-w-10 place-items-center px-2 text-sm font-semibold', TABLE_TONE_CLASS(table.status), table.shape === 'ROUND' ? 'rounded-full' : 'rounded-xl')}>{table.label}</span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground"><Users className="size-3.5" /> {table.seats}</span>
      </div>
      <TableStatusBadge status={table.status} />
    </button>
  );
}
