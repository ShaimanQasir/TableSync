'use client';

import { Badge } from '@/components/ui/badge';
import { humanize } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Toggle chips for choosing allergens or diets. */
export function PreferencePicker({ title, options, selected, onChange, tone = 'neutral' }: { title: string; options: string[]; selected: string[]; onChange: (next: string[]) => void; tone?: 'neutral' | 'danger' }) {
  const toggle = (code: string) => onChange(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]);
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((code) => {
          const on = selected.includes(code);
          return (
            <button key={code} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(code)} className="rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
              <Badge variant={on ? 'default' : 'outline'} className={cn('h-7 cursor-pointer px-3 text-sm font-normal', on && tone === 'danger' && 'bg-destructive text-white')}>
                {humanize(code)}
              </Badge>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
