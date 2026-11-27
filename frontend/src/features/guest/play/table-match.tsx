'use client';

import { Users } from 'lucide-react';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import type { useTableGames } from '@/hooks/use-table-games';
import { QuizScreen } from './quiz-screen';
import { Standings } from './standings';

type Games = ReturnType<typeof useTableGames>;

/** The match this guest is in: waiting for players, playing, or showing who won. */
export function TableMatch({ games }: { games: Games }) {
  const { current, ended, guestId, busy } = games;
  if (!current) return null;
  const { match, view, matchId } = current;
  const nameOf = (playerId: string) => match.players.find((p) => p.id === playerId)?.name ?? 'A player who left';
  const over = ended !== null || match.status === 'FINISHED' || match.status === 'ABANDONED';

  if (over) {
    return (
      <section aria-label="Result" className="space-y-4">
        <h2 className="text-center text-xl">{ended?.reason === 'TABLE_CLOSED' ? 'The table was closed' : match.status === 'FINISHED' ? 'Final scores' : 'This game has ended'}</h2>
        <Standings standings={ended?.results ?? view?.standings ?? []} nameOf={nameOf} me={guestId} />
        <div className="flex justify-center gap-2">
          <LoadingButton size="lg" loading={busy} disabled={games.status !== 'online'} onClick={() => games.create(match.gameKey)}>Play again</LoadingButton>
          <Button size="lg" variant="outline" onClick={games.dismiss}>Done</Button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {games.status !== 'online' && <p className="bg-warning/15 p-3 text-sm text-warning" role="status">Reconnecting. Your seat is held for a minute.</p>}
      {match.status === 'LOBBY' || !view ? (
        <section aria-label="Waiting room" className="space-y-4">
          <h2 className="text-xl">Menu Quiz</h2>
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Users className="size-4 text-brand" /> Everyone at your table can join from their own phone.</p>
          <ul aria-label="Players" className="divide-y border">
            {match.players.map((player) => (
              <li key={player.id} className="flex justify-between gap-3 px-4 py-3 text-sm">
                <span>{player.name}{player.id === guestId && <span className="ml-2 text-xs text-brand">you</span>}</span>
                <span className="text-xs text-muted-foreground">{player.id === match.hostId ? 'Host' : player.connected ? 'Ready' : 'Away'}</span>
              </li>
            ))}
          </ul>
          {match.hostId === guestId ? (
            <LoadingButton size="lg" className="w-full" loading={busy} onClick={() => games.start(matchId)}>Start the quiz</LoadingButton>
          ) : (
            <p className="text-center text-sm text-muted-foreground" role="status">Waiting for the host to start.</p>
          )}
        </section>
      ) : (
        <QuizScreen view={view} clockOffset={games.clockOffset} busy={busy} nameOf={nameOf} me={guestId} onAnswer={(choice) => games.answer(matchId, view.round - 1, choice)} />
      )}
      <div className="flex justify-center"><Button variant="ghost" disabled={busy} onClick={() => games.leave(matchId)}>Leave game</Button></div>
    </div>
  );
}
