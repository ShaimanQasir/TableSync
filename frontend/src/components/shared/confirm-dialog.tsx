'use client';

import { useState, type ReactNode } from 'react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { LoadingButton } from '@/components/shared/loading-button';

interface ConfirmDialogProps {
  trigger: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  /** Ask for a written reason (the API requires 3 or more characters for rejections, voids and failed payments). */
  reasonLabel?: string;
  pending?: boolean;
  onConfirm: (reason: string) => void;
}

export function ConfirmDialog({ trigger, title, description, confirmLabel, destructive = false, reasonLabel, pending = false, onConfirm }: ConfirmDialogProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const needsReason = reasonLabel !== undefined;
  const invalid = needsReason && reason.trim().length < 3;

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={trigger as React.ReactElement} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {needsReason && <Input autoFocus placeholder={reasonLabel} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <LoadingButton
            variant={destructive ? 'destructive' : 'default'}
            loading={pending}
            disabled={invalid}
            onClick={() => {
              onConfirm(reason.trim());
              setOpen(false);
              setReason('');
            }}
          >
            {confirmLabel}
          </LoadingButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
