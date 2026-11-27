'use client';

import { Plus, Trash2 } from 'lucide-react';
import { SelectField } from '@/components/shared/select-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { LineDraft } from '@/features/staff/menu/dish-form';
import { localName } from '@/features/staff/menu/menu-names';
import { useReference } from '@/hooks/use-guest-data';
import { humanize } from '@/lib/format';
import type { Ingredient } from '@/api';

export const newLine = (ingredientId: string): LineDraft => ({ ingredientId, quantity: '', unitCode: 'g', isRemovable: false });

interface IngredientLinesProps {
  lines: LineDraft[];
  ingredients: Ingredient[];
  mainLocale: string;
  error?: string;
  onChange: (lines: LineDraft[]) => void;
  onNewIngredient: () => void;
}

/** What goes into a dish: how much of each ingredient, and whether a guest may have it left out. */
export function IngredientLines({ lines, ingredients, mainLocale, error, onChange, onNewIngredient }: IngredientLinesProps) {
  const reference = useReference();
  const units = (reference.data?.units ?? []).map((u) => ({ value: u.code, label: u.code }));
  const nameOf = (id: string) => {
    const found = ingredients.find((i) => i.id === id);
    return found ? localName(found.translations, mainLocale) : 'Ingredient';
  };
  const unused = ingredients
    .filter((i) => !lines.some((line) => line.ingredientId === i.id))
    .map((i) => ({ value: i.id, label: localName(i.translations, mainLocale) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const change = (id: string, next: Partial<LineDraft>) => onChange(lines.map((line) => (line.ingredientId === id ? { ...line, ...next } : line)));

  return (
    <div className="space-y-3">
      {lines.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {lines.map((line) => {
            const name = nameOf(line.ingredientId);
            const allergens = ingredients.find((i) => i.id === line.ingredientId)?.allergens ?? [];
            return (
              <li key={line.ingredientId} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <div className="min-w-32 flex-1">
                  <p className="font-medium">{name}</p>
                  {allergens.length > 0 && <p className="text-xs text-destructive">{allergens.map((a) => humanize(a.allergenCode)).join(', ')}</p>}
                </div>
                <Input className="w-20 text-right tabular-nums" inputMode="decimal" placeholder="0" aria-label={`Amount of ${name}`} value={line.quantity} onChange={(e) => change(line.ingredientId, { quantity: e.target.value })} />
                <SelectField label={`Unit of ${name}`} hideLabel className="w-20" items={units} value={line.unitCode} onChange={(unitCode) => change(line.ingredientId, { unitCode })} />
                <Label className="flex items-center gap-2 text-xs font-normal">
                  <Checkbox checked={line.isRemovable} onCheckedChange={(isRemovable) => change(line.ingredientId, { isRemovable })} /> Guests may leave it out
                </Label>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Take ${name} out of the dish`} onClick={() => onChange(lines.filter((l) => l.ingredientId !== line.ingredientId))}>
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <SelectField
          label="Add an ingredient"
          hideLabel
          className="min-w-48 flex-1"
          placeholder={unused.length ? 'Add an ingredient…' : 'No more ingredients to add'}
          items={unused}
          value={null}
          onChange={(id) => onChange([...lines, newLine(id)])}
        />
        <Button type="button" variant="outline" onClick={onNewIngredient}><Plus /> New ingredient</Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
