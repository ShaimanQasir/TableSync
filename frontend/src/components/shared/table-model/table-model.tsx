import type { TableShape, TableStatus } from '@tablesync/contracts';
import { cn } from '@/lib/utils';
import { layoutTable } from './geometry';

/** Tabletop and chair colours for each live status. */
const TONE: Record<TableStatus, { top: string; chair: string }> = {
  FREE: { top: 'fill-card stroke-border', chair: 'fill-muted stroke-muted-foreground/40' },
  SEATED: { top: 'fill-info/15 stroke-info', chair: 'fill-info/30 stroke-info' },
  ORDERED: { top: 'fill-brand/15 stroke-brand', chair: 'fill-brand/30 stroke-brand' },
  FOOD_READY: { top: 'fill-success/15 stroke-success', chair: 'fill-success/30 stroke-success' },
  NEEDS_HELP: { top: 'fill-destructive/15 stroke-destructive', chair: 'fill-destructive/30 stroke-destructive' },
  BILL_REQUESTED: { top: 'fill-warning/15 stroke-warning', chair: 'fill-warning/30 stroke-warning' },
  PAYING: { top: 'fill-warning/15 stroke-warning', chair: 'fill-warning/30 stroke-warning' },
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
            <rect x={-s} y={-s * 0.75} width={s * 2} height={s * 1.75} rx={s * 0.15} className={cn('stroke-[1.5]', tone.chair)} />
            {/* The backrest, on the side away from the table. */}
            <rect x={-s} y={-s * 1.05} width={s * 2} height={s * 0.35} rx={0} className={cn('stroke-1', tone.chair)} />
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
        className={cn('stroke-[1.5] transition-colors', tone.top)}
      />
      <text x={centre.x} y={centre.y - 6} textAnchor="middle" dominantBaseline="central" fontSize={label.length > 4 ? 15 : 24} className="fill-foreground font-semibold">{label}</text>
      <text x={centre.x} y={centre.y + 18} textAnchor="middle" dominantBaseline="central" fontSize={11} className="fill-muted-foreground">{seats} seat{seats === 1 ? '' : 's'}</text>
    </svg>
  );
}
