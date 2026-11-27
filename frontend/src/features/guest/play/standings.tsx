import type { PlayerResult } from '@tablesync/contracts';
import { cn } from '@/lib/utils';

export function Standings({ standings, nameOf, me }: { standings: PlayerResult[]; nameOf: (playerId: string) => string; me: string }) {
  return (
    <ol aria-label="Scores" className="divide-y border">
      {standings.map((row) => (
        <li key={row.playerId} className={cn('flex items-center gap-3 px-4 py-3 text-sm', row.playerId === me && 'bg-brand/10')}>
          <span className="w-6 font-heading text-lg text-brand">{row.placement}</span>
          <span className="min-w-0 flex-1 truncate">
            {nameOf(row.playerId)}
            {row.playerId === me && <span className="ml-2 text-xs text-brand">you</span>}
          </span>
          <span className="tabular-nums">{row.score}</span>
        </li>
      ))}
    </ol>
  );
}
