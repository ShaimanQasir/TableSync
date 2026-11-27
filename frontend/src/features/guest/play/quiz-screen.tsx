'use client';

import type { QuizView } from '@tablesync/contracts';
import { useEffect, useState } from 'react';
import { DishPhoto } from '@/components/shared/dish-photo';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { Standings } from './standings';

const LETTERS = ['A', 'B', 'C', 'D'];
const QUESTION_SECONDS = 15;

/** Whole seconds until `endsAt`, as the server counts them. */
function useSecondsLeft(endsAt: number | null, clockOffset: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - now - clockOffset) / 1000));
}

interface QuizScreenProps {
  view: QuizView;
  clockOffset?: number;
  busy?: boolean;
  nameOf: (playerId: string) => string;
  me: string;
  onAnswer: (choice: number) => void;
}

/** One round of Menu Quiz: the question while it is open, then the right answer and the scores. Used solo and at the table. */
export function QuizScreen({ view, clockOffset = 0, busy = false, nameOf, me, onAnswer }: QuizScreenProps) {
  const seconds = useSecondsLeft(view.endsAt, clockOffset);
  const { question } = view;
  if (!question) return null;
  const open = view.phase === 'question';
  const answered = view.yourChoice !== null;

  return (
    <section aria-label="Question" className="space-y-4">
      <div className="flex items-baseline justify-between text-sm text-muted-foreground">
        <span>Question {view.round} of {view.total}</span>
        {open && <span className="tabular-nums" role="timer">{Math.min(seconds, QUESTION_SECONDS)} s</span>}
      </div>
      {open && <Progress value={Math.min(100, (seconds / QUESTION_SECONDS) * 100)} aria-label="Time left" />}
      {question.imagePath && <DishPhoto src={question.imagePath} name="the mystery dish" className="aspect-[4/3] w-full" />}
      <h2 className="text-xl">{question.prompt}</h2>
      <div className="grid gap-2">
        {question.options.map((option, index) => {
          const mine = view.yourChoice === index;
          const right = view.correct === index;
          // Said in words as well as colour.
          const note = right ? 'Correct' : mine ? (view.correct === null ? 'Your answer' : 'Not this one') : null;
          return (
            <button
              key={option}
              type="button"
              disabled={!open || !view.playing || answered || busy}
              aria-pressed={mine}
              onClick={() => onAnswer(index)}
              className={cn(
                'flex min-h-14 items-center gap-3 border bg-card px-4 py-3 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none enabled:hover:border-brand',
                mine && 'border-brand bg-brand/10',
                right && 'border-success bg-success/15',
                mine && view.correct !== null && !right && 'border-destructive bg-destructive/10',
              )}
            >
              <span aria-hidden className="font-heading text-lg text-brand">{LETTERS[index]}</span>
              <span className="min-w-0 flex-1">{option}</span>
              {note && <span className="shrink-0 text-xs font-medium">{note}</span>}
            </button>
          );
        })}
      </div>
      <p className="text-center text-sm text-muted-foreground" role="status">
        {!view.playing ? 'You join from the next question.'
          : view.phase === 'reveal' ? `You scored ${view.gained ?? 0} points.`
          : answered ? 'Answer sent. Waiting for the others.'
          : 'Choose one answer.'}
      </p>
      {view.phase === 'reveal' && view.standings.length > 1 && <Standings standings={view.standings} nameOf={nameOf} me={me} />}
    </section>
  );
}
