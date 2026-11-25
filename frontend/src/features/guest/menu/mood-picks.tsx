'use client';

import { MOODS, type Mood } from '@tablesync/contracts';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Money } from '@/components/shared/money';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useRecommend } from '@/hooks/use-guest-data';
import { humanize } from '@/lib/format';
import { cn } from '@/lib/utils';

const MOOD_LABEL: Record<Mood, string> = { COSY: 'Cosy', LIGHT: 'Light', TREAT: 'Treat myself', QUICK: 'Quick bite', ADVENTUROUS: 'Adventurous' };

/** "What are you in the mood for?" Picks come from the server and already respect this guest's allergies and diets. */
export function MoodPicks({ onPick }: { onPick: (dishId: string) => void }) {
  const [mood, setMood] = useState<Mood | null>(null);
  const recommend = useRecommend();

  const choose = (next: Mood) => {
    setMood(next);
    recommend.mutate({ mood: next, limit: 5 });
  };

  return (
    <section className="space-y-3 rounded-2xl border bg-gradient-to-br from-primary/10 via-card to-card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-primary" /> What are you in the mood for?</h2>
      <div className="flex flex-wrap gap-2">
        {MOODS.map((m) => (
          <button key={m} type="button" aria-pressed={mood === m} onClick={() => choose(m)} className="rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <Badge variant={mood === m ? 'default' : 'outline'} className="h-7 cursor-pointer px-3 text-sm font-normal">{MOOD_LABEL[m]}</Badge>
          </button>
        ))}
      </div>
      {recommend.isPending && <Skeleton className="h-16 w-full rounded-xl" />}
      {recommend.data && (
        <ul className={cn('space-y-2', recommend.isPending && 'opacity-50')}>
          {recommend.data.recommendations.length === 0 && <li className="text-sm text-muted-foreground">Nothing matches right now. Try another mood.</li>}
          {recommend.data.recommendations.map((r) => (
            <li key={r.dishId}>
              <button type="button" onClick={() => onPick(r.dishId)} className="flex w-full items-center justify-between gap-3 rounded-xl bg-background/70 p-3 text-left text-sm hover:bg-background">
                <span className="min-w-0">
                  <span className="block font-medium">{r.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{r.reasons.map(humanize).join(' · ')}</span>
                </span>
                <Money minor={r.priceMinor} className="shrink-0 tabular-nums" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
