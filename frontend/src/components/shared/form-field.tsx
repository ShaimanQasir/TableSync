import type { ComponentProps } from 'react';
import type { FieldError } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface FormFieldProps extends ComponentProps<typeof Input> {
  label: string;
  error?: FieldError | string;
  hint?: string;
}

/** A labelled input with its validation message underneath. Works with react-hook-form's `register(...)` spread in. */
export function FormField({ label, error, hint, id, ...props }: FormFieldProps) {
  const fieldId = id ?? props.name ?? label;
  const message = typeof error === 'string' ? error : error?.message;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={fieldId}>{label}</Label>
      <Input id={fieldId} aria-invalid={message ? true : undefined} aria-describedby={message ? `${fieldId}-error` : undefined} {...props} />
      {message ? (
        <p id={`${fieldId}-error`} className="text-xs text-destructive">{message}</p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
