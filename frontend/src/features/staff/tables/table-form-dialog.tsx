'use client';

import { createTableBody, DEFAULT_TABLE_SEATS, TABLE_SHAPES, uuid, type TableShape } from '@tablesync/contracts';
import { Minus, Plus } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { FormField } from '@/components/shared/form-field';
import { LoadingButton } from '@/components/shared/loading-button';
import { TableModel } from '@/components/shared/table-model/table-model';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { contractResolver } from '@/lib/form-errors';
import { humanize } from '@/lib/format';

const formShape = createTableBody.pick({ label: true, seats: true, shape: true });
export type TableFormValues = z.input<typeof formShape>;

/** The stepper stops here; the picture stays readable and larger parties are rare. */
const MAX_SEATS_IN_FORM = 20;

interface TableFormDialogProps {
  title: string;
  description: string;
  submitLabel: string;
  areas: { id: string; name: string }[];
  initial: { areaId: string; label: string; seats?: number; shape?: TableShape };
  pending: boolean;
  onSubmit: (areaId: string, values: TableFormValues, from: Element) => void;
  onClose: () => void;
}

/** Add or edit a table, with a live drawing of what it will look like. Mount it when needed: it starts from `initial`. */
export function TableFormDialog({ title, description, submitLabel, areas, initial, pending, onSubmit, onClose }: TableFormDialogProps) {
  const { register, handleSubmit, control, formState: { errors } } = useForm<TableFormValues & { areaId: string }>({
    resolver: contractResolver(formShape.extend({ areaId: uuid })),
    defaultValues: { areaId: initial.areaId, label: initial.label, seats: initial.seats ?? DEFAULT_TABLE_SEATS, shape: initial.shape ?? 'ROUND' },
  });
  const [label, seats, shape] = useWatch({ control, name: ['label', 'seats', 'shape'] });
  const areaItems = areas.map((a) => ({ value: a.id, label: a.name }));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <TableModel label={label?.trim() || '?'} seats={seats ?? DEFAULT_TABLE_SEATS} shape={shape ?? 'ROUND'} status="ORDERED" className="mx-auto max-w-56" />
        <form
          className="space-y-4"
          noValidate
          onSubmit={handleSubmit(({ areaId, ...values }, event) => onSubmit(areaId, values, (event?.target as Element) ?? document.body))}
        >
          <FormField label="Table name" placeholder="T9" maxLength={20} error={errors.label} {...register('label')} />

          <Controller control={control} name="seats" render={({ field }) => {
            const value = field.value ?? DEFAULT_TABLE_SEATS;
            return (
              <div className="space-y-1.5">
                <Label>Seats</Label>
                <div className="flex w-fit items-center gap-2 rounded-xl border p-1">
                  <Button type="button" variant="ghost" size="icon" aria-label="Fewer seats" disabled={value <= 1} onClick={() => field.onChange(value - 1)}><Minus /></Button>
                  <output className="w-10 text-center text-lg font-semibold tabular-nums" aria-label="Number of seats">{value}</output>
                  <Button type="button" variant="ghost" size="icon" aria-label="More seats" disabled={value >= MAX_SEATS_IN_FORM} onClick={() => field.onChange(value + 1)}><Plus /></Button>
                </div>
              </div>
            );
          }} />

          <Controller control={control} name="shape" render={({ field }) => (
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Shape</legend>
              <div className="grid grid-cols-3 gap-2">
                {TABLE_SHAPES.map((s) => (
                  <Button key={s} type="button" variant={field.value === s ? 'default' : 'outline'} aria-pressed={field.value === s} onClick={() => field.onChange(s)}>{humanize(s)}</Button>
                ))}
              </div>
            </fieldset>
          )} />

          {areas.length > 1 && (
            <Controller control={control} name="areaId" render={({ field }) => (
              <div className="space-y-1.5">
                <Label>Area</Label>
                <Select items={areaItems} value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full" aria-label="Area"><SelectValue /></SelectTrigger>
                  <SelectContent>{areaItems.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )} />
          )}
          <LoadingButton type="submit" size="lg" className="w-full" loading={pending}>{submitLabel}</LoadingButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
