import { Badge } from '@/components/ui/badge';
import { humanize } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Allergens or diets as small chips. `danger` marks the ones that matter to this guest. */
export function CodeChips({ codes, danger = [], emptyLabel }: { codes: string[]; danger?: string[]; emptyLabel?: string }) {
  if (codes.length === 0) return emptyLabel ? <span className="text-xs text-muted-foreground">{emptyLabel}</span> : null;
  return (
    <div className="flex flex-wrap gap-1">
      {codes.map((code) => (
        <Badge key={code} variant="outline" className={cn('font-normal', danger.includes(code) && 'border-destructive/40 bg-destructive/10 text-destructive')}>
          {humanize(code)}
        </Badge>
      ))}
    </div>
  );
}
