import type { TableShape, TableStatus } from '@tablesync/contracts';
import { cn } from '@/lib/utils';
import { layoutTable } from './geometry';

/** Tabletop and chair colours for each live status. */
const TONE: Record<TableStatus, { top: string; chair: string }> = {
  FREE: { top: 'fill-card stroke-border', chair: 'fill-muted stroke-muted-foreground/40' },
  SEATED: { top: 'fill-sky-500/15 stroke-sky-500', chair: 'fill-sky-500/30 stroke-sky-500' },
  ORDERED: { top: 'fill-primary/15 stroke-primary', chair: 'fill-primary/30 stroke-primary' },
  FOOD_READY: { top: 'fill-emerald-500/15 stroke-emerald-500', chair: 'fill-emerald-500/30 stroke-emerald-500' },
  NEEDS_HELP: { top: 'fill-red-500/15 stroke-red-500', chair: 'fill-red-500/30 stroke-red-500' },
  BILL_REQUESTED: { top: 'fill-amber-500/15 stroke-amber-500', chair: 'fill-amber-500/30 stroke-amber-500' },
  PAYING: { top: 'fill-amber-500/15 stroke-amber-500', chair: 'fill-amber-500/30 stroke-amber-500' },
};

interface TableModelProps {
  label: string;
  seats: number;
  shape: TableShape;
  status?: TableStatus;
  className?: string;
}

/** A table seen from above: the top with its label, and a numbered chair for every seat. Purely visual (wrap it in a button to make it act). */
export function TableModel({ label, seats, shape, status = 'FREE', className }: TableModelProps) {
  const layout = layoutTable(seats, shape);
  const { width, height, chairSize: s } = layout;
  const tone = TONE[status];
  const centre = { x: width / 2, y: height / 2 };

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={cn('h-auto w-full select-none', className)} aria-hidden="true" data-testid="table-model">
      {layout.chairs.map((chair) => (
        <g key={chair.seat} data-testid="chair" transform={`translate(${chair.x} ${chair.y})`}>
          <g transform={`rotate(${chair.rotation})`}>
            <rect x={-s} y={-s * 0.75} width={s * 2} height={s * 1.75} rx={s * 0.55} className={cn('stroke-[1.5]', tone.chair)} />
            {/* The backrest, on the side away from the table. */}
            <rect x={-s} y={-s * 1.05} width={s * 2} height={s * 0.35} rx={s * 0.17} className={cn('stroke-1', tone.chair)} />
          </g>
          {s >= 8 && (
            <text textAnchor="middle" dominantBaseline="central" fontSize={s * 0.85} className="fill-foreground font-medium">{chair.seat}</text>
          )}
        </g>
      ))}
      <rect
        x={centre.x - layout.topHalfWidth}
        y={centre.y - layout.topHalfHeight}
        width={layout.topHalfWidth * 2}
        height={layout.topHalfHeight * 2}
        rx={layout.cornerRadius}
        className={cn('stroke-2 drop-shadow-md transition-colors', tone.top)}
      />
      <text x={centre.x} y={centre.y - 6} textAnchor="middle" dominantBaseline="central" fontSize={label.length > 4 ? 15 : 24} className="fill-foreground font-semibold">{label}</text>
      <text x={centre.x} y={centre.y + 18} textAnchor="middle" dominantBaseline="central" fontSize={11} className="fill-muted-foreground">{seats} seat{seats === 1 ? '' : 's'}</text>
    </svg>
  );
}
