'use client';

import { shortText } from '@tablesync/contracts';
import { useState } from 'react';
import { FormField } from '@/components/shared/form-field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface NameDialogProps {
  title: string;
  description: string;
  label: string;
  placeholder?: string;
  submitLabel: string;
  initialName?: string;
  /** An optional second field, such as the name in a second language. */
  extra?: { label: string; initial?: string; dir?: 'rtl' };
  pending: boolean;
  onSubmit: (name: string, extra: string) => void;
  onClose: () => void;
}

/** Add or rename something that is mainly a name (an area, a category, a kitchen station). Mount it when needed. */
export function NameDialog({ title, description, label, placeholder, submitLabel, initialName = '', extra, pending, onSubmit, onClose }: NameDialogProps) {
  const [name, setName] = useState(initialName);
  const [second, setSecond] = useState(extra?.initial ?? '');
  const [error, setError] = useState<string>();

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = shortText.safeParse(name);
            if (!parsed.success) return setError(name.trim() ? 'At most 120 characters' : 'This field is required');
            onSubmit(parsed.data, second.trim());
          }}
        >
          <FormField label={label} placeholder={placeholder} maxLength={120} value={name} error={error} onChange={(e) => { setName(e.target.value); setError(undefined); }} />
          {extra && <FormField label={extra.label} dir={extra.dir} maxLength={120} value={second} onChange={(e) => setSecond(e.target.value)} />}
          <LoadingButton type="submit" className="w-full" loading={pending}>{submitLabel}</LoadingButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
