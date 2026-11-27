'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { joinSessionBody } from '@tablesync/contracts';
import { ArrowRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/shared/form-field';
import { LoadingButton } from '@/components/shared/loading-button';

const formShape = z.object({ joinCode: joinSessionBody.shape.joinCode.unwrap() });

/** Only for branches that ask for the waiter's code: one field, nothing else. */
export function CodeForm({ pending, onSubmit }: { pending: boolean; onSubmit: (joinCode: string) => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm<z.input<typeof formShape>>({ resolver: zodResolver(formShape, { error: () => 'Enter the 6-character code' }) });
  return (
    <form onSubmit={handleSubmit(({ joinCode }) => onSubmit(joinCode))} className="space-y-4" noValidate>
      <FormField
        label="Table code"
        placeholder="6 characters from your waiter"
        autoCapitalize="characters"
        autoComplete="one-time-code"
        maxLength={6}
        className="h-12 text-center font-mono text-2xl uppercase tracking-[0.35em]"
        hint="This restaurant asks for the code your waiter gives you."
        error={errors.joinCode}
        {...register('joinCode', { setValueAs: (value: string) => value.toUpperCase() })}
      />
      <LoadingButton type="submit" size="lg" className="h-11 w-full text-base" loading={pending}>Start ordering <ArrowRight /></LoadingButton>
    </form>
  );
}
