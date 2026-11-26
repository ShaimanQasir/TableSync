'use client';

import { createAreaBody } from '@tablesync/contracts';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormField } from '@/components/shared/form-field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { contractResolver } from '@/lib/form-errors';

const formShape = createAreaBody.pick({ name: true });
type AreaFormValues = z.input<typeof formShape>;

interface AreaFormDialogProps {
  title: string;
  submitLabel: string;
  initialName?: string;
  pending: boolean;
  onSubmit: (name: string) => void;
  onClose: () => void;
}

/** Add or rename a part of the room (Indoor, Terrace...). Mount it when needed. */
export function AreaFormDialog({ title, submitLabel, initialName = '', pending, onSubmit, onClose }: AreaFormDialogProps) {
  const { register, handleSubmit, formState: { errors } } = useForm<AreaFormValues>({ resolver: contractResolver(formShape), defaultValues: { name: initialName } });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Areas group tables the way your room is laid out.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" noValidate onSubmit={handleSubmit((values) => onSubmit(values.name))}>
          <FormField label="Area name" placeholder="Rooftop" maxLength={120} error={errors.name} {...register('name')} />
          <LoadingButton type="submit" className="w-full" loading={pending}>{submitLabel}</LoadingButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
