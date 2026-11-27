'use client';

import { Flame, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { FormField } from '@/components/shared/form-field';
import { LoadingButton } from '@/components/shared/loading-button';
import { NameDialog } from '@/components/shared/name-dialog';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { SelectField } from '@/components/shared/select-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { draftFrom, parseDraft, type DishDraft, type DraftErrors } from '@/features/staff/menu/dish-form';
import { IngredientDialog } from '@/features/staff/menu/ingredient-dialog';
import { IngredientLines, newLine } from '@/features/staff/menu/ingredient-lines';
import { localName, nextSortOrder, type MenuLanguage } from '@/features/staff/menu/menu-names';
import { PhotoField } from '@/features/staff/menu/photo-field';
import { RecipeFields } from '@/features/staff/menu/recipe-fields';
import { STATION_FIELD } from '@/features/staff/menu/stations-tab';
import { useDish, useSaveDish, useStationActions, type MenuData } from '@/hooks/use-menu-admin';
import { cn } from '@/lib/utils';
import type { AdminDish } from '@/api';

interface DishEditorProps {
  restaurantId: string;
  data: MenuData;
  languages: MenuLanguage[];
  /** Null adds a new dish to `categoryId`. */
  dishId: string | null;
  categoryId: string;
  onClose: () => void;
}

/** Everything about one dish in one place. Mount it when needed. */
export function DishEditor({ dishId, onClose, ...props }: DishEditorProps) {
  const dish = useDish(dishId);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{dishId ? 'Edit dish' : 'Add a dish'}</DialogTitle>
          <DialogDescription>Guests see the change as soon as you save.</DialogDescription>
        </DialogHeader>
        {dishId === null ? (
          <DishForm {...props} dish={null} onClose={onClose} />
        ) : (
          <QueryBoundary query={dish}>{(loaded) => <DishForm {...props} dish={loaded} onClose={onClose} />}</QueryBoundary>
        )}
      </DialogContent>
    </Dialog>
  );
}

const comparable = (steps: { instruction: string; durationSeconds: number | null }[]) => JSON.stringify(steps.map((s) => [s.instruction, s.durationSeconds]));

function DishForm({ restaurantId, data, languages, dish, categoryId, onClose }: Omit<DishEditorProps, 'dishId'> & { dish: AdminDish | null }) {
  const [main] = languages;
  const [draft, setDraft] = useState(() => draftFrom(dish, languages.map((l) => l.code), { categoryId, stationId: data.stations[0]?.id ?? '' }));
  const [attempted, setAttempted] = useState(false);
  const [target, setTarget] = useState(dish && { id: dish.id, version: dish.version });
  /** undefined keeps the saved picture, null removes it, a data URL replaces it. */
  const [photo, setPhoto] = useState<string | null>();
  const [creating, setCreating] = useState<'station' | 'ingredient' | null>(null);
  const save = useSaveDish(restaurantId);
  const stations = useStationActions(restaurantId);
  const set = <K extends keyof DishDraft>(key: K, value: DishDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const parsed = parseDraft(draft, main.code);
  // Problems appear after the first save attempt and disappear as they are fixed.
  const errors: DraftErrors = attempted && !parsed.ok ? parsed.errors : {};

  const submit = () => {
    setAttempted(true);
    if (!parsed.ok) return;
    // A new dish, or one moved to another category, goes to the end of that category.
    const sortOrder = nextSortOrder(data.dishes.filter((d) => d.categoryId === parsed.dish.categoryId && d.id !== target?.id));
    const moved = dish?.categoryId !== parsed.dish.categoryId;
    save.mutate(
      {
        target,
        dish: moved ? { ...parsed.dish, sortOrder } : parsed.dish,
        steps: comparable(parsed.steps) === comparable(dish?.steps ?? []) ? undefined : parsed.steps,
        // Removing is only needed when there is a saved picture to remove.
        photo: photo === null && !dish?.imagePath ? undefined : photo,
        onStored: (stored) => setTarget({ id: stored.id, version: stored.version }),
      },
      { onSuccess: onClose },
    );
  };

  return (
    <>
      <form className="space-y-6" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <PhotoField src={photo === undefined ? (dish?.imagePath ?? null) : photo} name={draft.texts[main.code]?.name ?? ''} onChange={setPhoto} />

        <Section title="Name and description">
          <div className={cn('grid gap-4', languages.length > 1 && 'sm:grid-cols-2')}>
            {languages.map((language, index) => {
              const text = draft.texts[language.code] ?? { name: '', description: '' };
              const dir = language.rtl ? 'rtl' : undefined;
              const change = (next: Partial<typeof text>) => set('texts', { ...draft.texts, [language.code]: { ...text, ...next } });
              return (
                <div key={language.code} className="space-y-2">
                  <FormField label={`Dish name (${language.label})`} dir={dir} maxLength={120} placeholder={index === 0 ? 'Chicken Karahi' : undefined} value={text.name} error={index === 0 ? errors.name : undefined} onChange={(e) => change({ name: e.target.value })} />
                  <Textarea dir={dir} maxLength={500} aria-label={`Description (${language.label})`} placeholder={`Description in ${language.label} (optional)`} value={text.description} onChange={(e) => change({ description: e.target.value })} />
                </div>
              );
            })}
          </div>
          {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
        </Section>

        <Section title="Price and kitchen">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Price" inputMode="decimal" placeholder="1450" value={draft.price} error={errors.price} onChange={(e) => set('price', e.target.value)} />
            <SelectField
              label="Category"
              items={data.categories.map((c) => ({ value: c.id, label: localName(c.translations, main.code) }))}
              value={draft.categoryId || null}
              error={errors.categoryId}
              onChange={(value) => set('categoryId', value)}
            />
            <div className="flex items-start gap-2 sm:col-span-2">
              <SelectField
                label="Kitchen station"
                className="flex-1"
                placeholder="Who cooks it?"
                items={data.stations.map((s) => ({ value: s.id, label: s.name }))}
                value={draft.stationId || null}
                error={errors.stationId}
                onChange={(value) => set('stationId', value)}
              />
              <Button type="button" variant="outline" className="mt-5" onClick={() => setCreating('station')}><Plus /> New station</Button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <FormField label="Prep minutes" inputMode="numeric" value={draft.prepMinutes} error={errors.prepMinutes} onChange={(e) => set('prepMinutes', e.target.value)} />
            <FormField label="Serves" inputMode="numeric" value={draft.serves} error={errors.serves} onChange={(e) => set('serves', e.target.value)} />
            <FormField label="Calories" inputMode="numeric" placeholder="Optional" value={draft.calories} error={errors.calories} onChange={(e) => set('calories', e.target.value)} />
          </div>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Spice level</legend>
            <div className="flex flex-wrap gap-1">
              {[0, 1, 2, 3, 4, 5].map((level) => (
                <Button key={level} type="button" size="sm" variant={draft.spiceLevel === level ? 'default' : 'outline'} aria-pressed={draft.spiceLevel === level} aria-label={level ? `Spice level ${level}` : 'Not spicy'} onClick={() => set('spiceLevel', level)}>
                  {level === 0 ? 'None' : <>{level} <Flame /></>}
                </Button>
              ))}
            </div>
          </fieldset>
        </Section>

        <Section title="Ingredients">
          <IngredientLines lines={draft.ingredients} ingredients={data.ingredients} mainLocale={main.code} error={errors.ingredients} onChange={(lines) => set('ingredients', lines)} onNewIngredient={() => setCreating('ingredient')} />
        </Section>

        <Section title="Recipe for the kitchen (optional)">
          <RecipeFields steps={draft.steps} error={errors.steps} onChange={(steps) => set('steps', steps)} />
        </Section>

        <div className="sticky -bottom-4 -mx-4 -mb-4 space-y-2 border-t bg-popover p-4">
          {Object.keys(errors).length > 0 && <p role="alert" className="text-sm text-destructive">Please check the highlighted fields.</p>}
          <LoadingButton type="submit" size="lg" className="w-full" loading={save.isPending}>{target ? 'Save dish' : 'Add to menu'}</LoadingButton>
        </div>
      </form>

      {/* Outside the form above, so submitting one of these does not also submit the dish. */}
      {creating === 'station' && (
        <NameDialog title="New kitchen station" {...STATION_FIELD} submitLabel="Create station" pending={stations.create.isPending} onClose={() => setCreating(null)}
          onSubmit={(name) => stations.create.mutate(name, { onSuccess: (station) => { set('stationId', station.id); setCreating(null); } })} />
      )}
      {creating === 'ingredient' && (
        <IngredientDialog restaurantId={restaurantId} ingredient={null} languages={languages} onClose={() => setCreating(null)}
          onSaved={(ingredient) => setDraft((current) => ({ ...current, ingredients: [...current.ingredients, newLine(ingredient.id)] }))} />
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}
