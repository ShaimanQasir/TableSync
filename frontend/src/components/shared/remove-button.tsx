import { Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';

interface RemoveButtonProps {
  /** Names the thing, for screen readers and the question: "Remove category Desserts". */
  label: string;
  /** What happens, shown before confirming. */
  description: string;
  confirmLabel: string;
  /** Set while it cannot be removed; the button is disabled and says why. */
  blockedReason?: string;
  onConfirm: () => void;
}

/** The small bin icon next to something that can be removed, always asking first. */
export function RemoveButton({ label, description, confirmLabel, blockedReason, onConfirm }: RemoveButtonProps) {
  if (blockedReason) {
    return <Button variant="ghost" size="icon-sm" disabled aria-label={`${label} (${blockedReason})`} title={blockedReason}><Trash2 /></Button>;
  }
  return (
    <ConfirmDialog
      trigger={<Button variant="ghost" size="icon-sm" aria-label={label}><Trash2 className="text-destructive" /></Button>}
      title={`${label}?`}
      description={description}
      confirmLabel={confirmLabel}
      destructive
      onConfirm={onConfirm}
    />
  );
}
