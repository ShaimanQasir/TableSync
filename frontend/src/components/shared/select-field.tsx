import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface SelectFieldProps<T extends string> {
  label: string;
  items: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string;
  /** Keep the label for screen readers only, for rows where the meaning is obvious. */
  hideLabel?: boolean;
  className?: string;
}

/** A labelled drop-down with its validation message underneath. */
export function SelectField<T extends string>({ label, items, value, onChange, placeholder, error, hideLabel = false, className }: SelectFieldProps<T>) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {!hideLabel && <Label>{label}</Label>}
      <Select items={items} value={value} onValueChange={(next) => next !== null && onChange(next as T)}>
        <SelectTrigger className="w-full" aria-label={label} aria-invalid={error ? true : undefined}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
