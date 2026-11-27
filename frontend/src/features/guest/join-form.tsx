'use client';

import { joinSessionBody } from '@tablesync/contracts';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { publicApi, type TableLanding } from '@/api';
import { FormField } from '@/components/shared/form-field';
import { LoadingButton } from '@/components/shared/loading-button';
import { PreferencePicker } from '@/features/guest/preference-picker';
import { ROUTES } from '@/config/routes';
import { useAction } from '@/hooks/use-action';
import { useReference } from '@/hooks/use-guest-data';
import { useGuestStore } from '@/stores/guest-store';
import { contractResolver } from '@/lib/form-errors';

const formShape = joinSessionBody.pick({ displayName: true, joinCode: true });
type FormValues = z.input<typeof formShape>;

/** The guest's one-time sign-in to a table: a name, the join code when the waiter gave one, and any allergies. */
export function JoinForm({ landing, qrToken, entryPath }: { landing: TableLanding; qrToken: string; entryPath: string }) {
  const router = useRouter();
  const reference = useReference();
  const [allergens, setAllergens] = useState<string[]>([]);
  const [diets, setDiets] = useState<string[]>([]);
  const needsCode = !landing.branch.selfOpenSessions;
  const savedName = useGuestStore.getState().displayName;
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: contractResolver(formShape),
    defaultValues: { displayName: savedName },
  });

  const join = useAction((values: FormValues) =>
    publicApi.join({
      qrToken,
      deviceUuid: useGuestStore.getState().ensureDeviceUuid(),
      displayName: values.displayName,
      joinCode: values.joinCode || undefined,
      allergens,
      diets,
    }),
  );

  const submit = handleSubmit((values) =>
    join.mutate(values, {
      onSuccess: (result) => {
        useGuestStore.getState().start(result, values.displayName, entryPath);
        router.replace(ROUTES.guest.menu);
      },
    }),
  );

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormField label="Your name" placeholder="So the kitchen knows whose order it is" autoComplete="given-name" maxLength={40} error={errors.displayName} {...register('displayName')} />
      {needsCode && (
        <FormField
          label="Table code"
          placeholder="6 characters from your waiter"
          autoCapitalize="characters"
          maxLength={6}
          className="font-mono uppercase tracking-[0.3em] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal"
          hint="Ask your waiter to open the table and read you the code."
          error={errors.joinCode}
          {...register('joinCode', { setValueAs: (value: string) => (value ? value.toUpperCase() : undefined) })}
        />
      )}
      <div className="space-y-4 rounded-2xl border bg-accent/30 p-4">
        <p className="flex items-center gap-2 text-sm font-medium"><ShieldAlert className="size-4 text-brand" /> Allergies and diets (optional)</p>
        <PreferencePicker title="I am allergic to" tone="danger" options={(reference.data?.allergens ?? []).map((a) => a.code)} selected={allergens} onChange={setAllergens} />
        <PreferencePicker title="I follow" options={(reference.data?.diets ?? []).map((d) => d.code)} selected={diets} onChange={setDiets} />
        <p className="text-xs text-muted-foreground">We hide dishes you cannot eat and warn the kitchen.</p>
      </div>
      <LoadingButton type="submit" size="lg" className="h-11 w-full text-base" loading={join.isPending}>
        Start ordering <ArrowRight />
      </LoadingButton>
    </form>
  );
}
