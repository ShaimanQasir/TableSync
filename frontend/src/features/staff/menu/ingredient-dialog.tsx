'use client';

import { shortText } from '@tablesync/contracts';
import { useState } from 'react';
import { FormField } from '@/components/shared/form-field';
import { LoadingButton } from '@/components/shared/loading-button';
import { PreferencePicker } from '@/components/shared/preference-picker';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { localName, mergeNames, type MenuLanguage } from '@/features/staff/menu/menu-names';
import { useReference } from '@/hooks/use-guest-data';
import { useIngredientActions } from '@/hooks/use-menu-admin';
import type { Ingredient } from '@/api';

interface IngredientDialogProps {
  restaurantId: string;
  /** Null adds a new ingredient. */
  ingredient: Ingredient | null;
  languages: MenuLanguage[];
  onSaved?: (ingredient: Ingredient) => void;
  onClose: () => void;
}

/** Add or edit an ingredient. Its allergens and diets are what protect guests, on every dish that uses it. Mount it when needed. */
export function IngredientDialog({ restaurantId, ingredient, languages, onSaved, onClose }: IngredientDialogProps) {
  const reference = useReference();
  const actions = useIngredientActions(restaurantId);
  const [main, second] = languages;
  const saved = ingredient?.translations.map((t) => ({ locale: t.localeCode, name: t.name })) ?? [];
  const savedName = (locale?: string) => saved.find((t) => t.locale === locale)?.name ?? '';
  const [name, setName] = useState(() => savedName(main.code));
  const [extra, setExtra] = useState(() => savedName(second?.code));
  const [allergens, setAllergens] = useState(() => ingredient?.allergens.map((a) => a.allergenCode) ?? []);
  const [diets, setDiets] = useState(() => ingredient?.dietConflicts.map((d) => d.dietCode) ?? []);
  const [error, setError] = useState<string>();

  const submit = () => {
    if (!shortText.safeParse(name).success) return setError('Give the ingredient a name');
    const translations = mergeNames(saved, { [main.code]: name, ...(second ? { [second.code]: extra } : {}) });
    const body = { translations, allergens, dietConflicts: diets };
    const done = {
      onSuccess: (result: Ingredient) => {
        onSaved?.(result);
        onClose();
      },
    };
    if (ingredient) actions.update.mutate({ ingredientId: ingredient.id, body }, done);
    else actions.create.mutate(body, done);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{ingredient ? `Edit ${localName(saved, main.code)}` : 'New ingredient'}</DialogTitle>
          <DialogDescription>Guests with allergies and diets are warned from what you tick here.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <FormField label={`Ingredient name (${main.label})`} placeholder="Cashew" maxLength={120} value={name} error={error} onChange={(e) => { setName(e.target.value); setError(undefined); }} />
          {second && <FormField label={`Name in ${second.label} (optional)`} dir={second.rtl ? 'rtl' : undefined} maxLength={120} value={extra} onChange={(e) => setExtra(e.target.value)} />}
          <PreferencePicker title="Allergens it contains" tone="danger" options={reference.data?.allergens.map((a) => a.code) ?? []} selected={allergens} onChange={setAllergens} />
          <PreferencePicker title="Not suitable for these diets" options={reference.data?.diets.map((d) => d.code) ?? []} selected={diets} onChange={setDiets} />
          <LoadingButton type="submit" className="w-full" loading={actions.create.isPending || actions.update.isPending}>
            {ingredient ? 'Save ingredient' : 'Create ingredient'}
          </LoadingButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
