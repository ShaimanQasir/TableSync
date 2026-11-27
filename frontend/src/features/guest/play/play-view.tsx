'use client';

import { menuQuiz, menuToQuizContent, seededRandom } from '@tablesync/games';
import { Gamepad2 } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingButton } from '@/components/shared/loading-button';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { useMenu } from '@/hooks/use-guest-data';
import { useHydrated } from '@/hooks/use-hydrated';
import { useTableGames } from '@/hooks/use-table-games';
import { useGameStore } from '@/stores/game-store';
import { useGuestStore } from '@/stores/guest-store';
import { FoodReadyBanner } from './food-ready-banner';
import { SoloQuiz } from './solo-quiz';
import { TableMatch } from './table-match';

/** One page with views inside it, so it opens without a connection: the choice of games, a solo game or a table game. */
export function PlayView() {
  const enabled = useGuestStore((s) => s.join?.branch.gamesEnabled !== false);
  if (!enabled) return <EmptyState icon={Gamepad2} title="Games are switched off" description="This restaurant is not offering table games." />;
  return <Games />;
}

function Games() {
  const games = useTableGames();
  const menu = useMenu();
  const hydrated = useHydrated(useGameStore);
  const saved = useGameStore((s) => s.solo);
  const save = useGameStore((s) => s.save);
  const solo = hydrated && saved?.guestId === games.guestId ? saved.state : null;

  const playSolo = () => {
    if (!menu.data) return;
    const now = Date.now();
    save(games.guestId, menuQuiz.setup({ players: ['solo'], content: menuToQuizContent(menu.data), now, random: seededRandom(now) }));
  };

  const others = games.lobby.filter((m) => !m.players.some((p) => p.id === games.guestId));
  const online = games.status === 'online';

  return (
    <>
      <FoodReadyBanner />
      {games.current ? (
        <TableMatch games={games} />
      ) : solo ? (
        <SoloQuiz guestId={games.guestId} state={solo} onAgain={playSolo} />
      ) : (
        <>
          <PageHeader title="Play" description="Something to enjoy while the kitchen works." />
          <section aria-label="Menu Quiz" className="space-y-4 border bg-card p-4">
            <div className="space-y-1">
              <h2 className="text-xl">Menu Quiz</h2>
              <p className="text-sm text-muted-foreground">Eight quick questions about this menu, and a little food trivia. Faster answers score more.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <LoadingButton size="lg" loading={games.busy} disabled={!online} onClick={() => games.create('menu-quiz')}>Play with the table</LoadingButton>
              <Button size="lg" variant="outline" disabled={!menu.data} onClick={playSolo}>Play solo</Button>
            </div>
            {!online && (
              <p className="text-sm text-muted-foreground" role="status">
                {games.status === 'outdated' ? 'Refresh the app to play with your table.'
                  : games.status === 'refused' ? 'Table games ended with your visit.'
                  : games.status === 'connecting' ? 'Connecting to your table…'
                  : 'Playing with the table needs a connection. Solo play works without one.'}
              </p>
            )}
          </section>
          {others.length > 0 && (
            <section aria-label="Games at your table" className="space-y-2">
              <h2 className="text-lg">At your table</h2>
              <ul className="divide-y border">
                {others.map((match) => (
                  <li key={match.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0 text-sm">
                      <p className="truncate">Menu Quiz with {match.players.map((p) => p.name).join(', ')}</p>
                      <p className="text-xs text-muted-foreground">{match.status === 'LOBBY' ? 'Waiting to start' : 'Playing now'}</p>
                    </div>
                    <Button disabled={games.busy || !online} onClick={() => games.join(match.id)}>Join</Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
