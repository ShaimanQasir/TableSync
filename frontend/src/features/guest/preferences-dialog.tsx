'use client';

import { useState, type ReactElement } from 'react';
import { FormField } from '@/components/shared/form-field';
import { LoadingButton } from '@/components/shared/loading-button';
import { PreferencePicker } from '@/components/shared/preference-picker';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useGuestSession, useReference, useSavePreferences } from '@/hooks/use-guest-data';
import { useGuestStore } from '@/stores/guest-store';

/** The guest's name, allergies and diets. Saved for this visit and remembered on the phone for the next scan. */
export function PreferencesDialog({ trigger }: { trigger: ReactElement }) {
  const [open, setOpen] = useState(false);
  const session = useGuestSession();
  const reference = useReference();
  const save = useSavePreferences();
  const [name, setName] = useState('');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [diets, setDiets] = useState<string[]>([]);

  const change = (next: boolean) => {
    if (next) {
      setName(useGuestStore.getState().profile.displayName ?? '');
      setAllergens(session.data?.guest.allergens ?? []);
      setDiets(session.data?.guest.diets ?? []);
    }
    setOpen(next);
  };

  const submit = () => {
    const displayName = name.trim() || undefined;
    save.mutate(
      { displayName, allergens, diets },
      {
        onSuccess: () => {
          useGuestStore.getState().saveProfile({ displayName, allergens, diets });
          setOpen(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>About you</DialogTitle>
          <DialogDescription>The menu marks what you cannot eat, and the kitchen is warned. This phone remembers it for next time.</DialogDescription>
        </DialogHeader>
        <FormField label="Your name (optional)" placeholder={session.data?.guest.displayName ?? ''} maxLength={40} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
        <PreferencePicker title="I am allergic to" tone="danger" options={(reference.data?.allergens ?? []).map((a) => a.code)} selected={allergens} onChange={setAllergens} />
        <PreferencePicker title="I follow" options={(reference.data?.diets ?? []).map((d) => d.code)} selected={diets} onChange={setDiets} />
        <LoadingButton size="lg" loading={save.isPending} onClick={submit}>Save</LoadingButton>
      </DialogContent>
    </Dialog>
  );
}
