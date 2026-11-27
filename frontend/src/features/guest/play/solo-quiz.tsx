'use client';

import { menuQuiz, type QuizState } from '@tablesync/games';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { useGameStore } from '@/stores/game-store';
import { QuizScreen } from './quiz-screen';

const SOLO = 'solo';

/** Menu Quiz alone: the same engine the server runs, played on the phone, so it works with no connection. */
export function SoloQuiz({ guestId, state, onAgain }: { guestId: string; state: QuizState; onAgain: () => void }) {
  const save = useGameStore((s) => s.save);
  const clear = useGameStore((s) => s.clear);

  useEffect(() => {
    const timer = setInterval(() => {
      const next = menuQuiz.onDeadline(state, { now: Date.now(), random: Math.random });
      if (next !== state) save(guestId, next);
    }, 250);
    return () => clearInterval(timer);
  }, [state, guestId, save]);

  const answer = (choice: number) => {
    const outcome = menuQuiz.apply(state, SOLO, { type: 'answer', question: state.index, choice }, { now: Date.now(), random: Math.random });
    if (outcome.ok) save(guestId, outcome.state);
  };

  if (state.phase === 'finished') {
    return (
      <section aria-label="Result" className="space-y-4 text-center">
        <h2 className="text-xl">Quiz complete</h2>
        <p className="font-heading text-5xl text-brand">{state.players[SOLO]?.score ?? 0}</p>
        <p className="text-sm text-muted-foreground">points</p>
        <div className="flex justify-center gap-2">
          <Button size="lg" onClick={onAgain}>Play again</Button>
          <Button size="lg" variant="outline" onClick={clear}>Done</Button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <QuizScreen view={menuQuiz.view(state, SOLO)} nameOf={() => 'You'} me={SOLO} onAnswer={answer} />
      <div className="flex justify-center"><Button variant="ghost" onClick={clear}>Stop playing</Button></div>
    </div>
  );
}
