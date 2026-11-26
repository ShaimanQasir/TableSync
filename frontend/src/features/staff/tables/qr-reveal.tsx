'use client';

import { Download, Printer, RefreshCw, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Image from 'next/image';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { CopyButton } from '@/components/shared/copy-button';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { ToneBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import type { TableQr } from '@/api';
import { downloadImage, printCard } from '@/features/staff/tables/qr-files';
import { useReplaceQr, useTableQr } from '@/hooks/use-staff-data';

/** Which table to show, and where on screen it was clicked: the code grows out of the middle of that table. */
export interface QrTarget {
  tableId: string;
  label: string;
  origin: { x: number; y: number };
}

/** The centre of an element on screen, the starting point of the reveal. */
export const centreOf = (element: Element): { x: number; y: number } => {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

interface QrRevealProps {
  target: QrTarget | null;
  onClose: () => void;
  /** Managers may replace a code (for example after it was photographed and abused). */
  canReplace?: boolean;
  /** Extra buttons for the page that opened it, such as editing the table. */
  actions?: ReactNode;
}

export function QrReveal(props: QrRevealProps) {
  // Portalled to <body> so no transformed or clipped ancestor can offset the full-screen overlay.
  if (typeof document === 'undefined') return null;
  return createPortal(<AnimatePresence>{props.target && <Overlay key={props.target.tableId} {...props} target={props.target} />}</AnimatePresence>, document.body);
}

function Overlay({ target, onClose, canReplace = false, actions }: QrRevealProps & { target: QrTarget }) {
  const reduced = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const qr = useTableQr(target.tableId);

  // While open the page behind neither scrolls nor takes focus; focus returns to what opened the card.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    // Everything already on the page is made inert; dialogs opened from the card are added later and stay usable.
    const behind = [...document.body.children].filter((el) => !el.contains(panel.current) && !el.hasAttribute('inert'));
    behind.forEach((el) => el.setAttribute('inert', ''));
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    return () => {
      behind.forEach((el) => el.removeAttribute('inert'));
      document.body.style.overflow = overflow;
      // Leave focus alone if something else (an edit dialog opened from the card) has already taken it.
      if (!document.activeElement || document.activeElement === document.body) opener?.focus();
    };
  }, []);

  // Escape closes the card wherever focus is, except when it belongs to a dialog opened on top (such as a confirmation).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const dialogOfTarget = (event.target as Element | null)?.closest?.('[role="dialog"], [role="alertdialog"]');
      if (event.key === 'Escape' && (!dialogOfTarget || dialogOfTarget === panel.current)) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // The card starts as a dot on the table's centre and flies to the middle of the screen.
  const hidden = reduced
    ? { opacity: 0 }
    : { opacity: 0, scale: 0.08, rotate: -14, x: target.origin.x - window.innerWidth / 2, y: target.origin.y - window.innerHeight / 2 };

  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto p-4">
      <motion.button
        type="button"
        tabIndex={-1}
        aria-label="Close"
        className="fixed inset-0 cursor-default bg-black/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={`QR code for table ${target.label}`}
        className="relative w-full max-w-sm rounded-3xl border bg-card p-6 text-center shadow-2xl shadow-primary/20"
        initial={hidden}
        animate={{ opacity: 1, scale: 1, rotate: 0, x: 0, y: 0 }}
        exit={hidden}
        transition={reduced ? { duration: 0.15 } : { type: 'spring', stiffness: 120, damping: 18 }}
        // A dialog that was closing while this opened may have taken focus back; claim it again once the card has landed.
        onAnimationComplete={() => {
          if (!panel.current?.contains(document.activeElement)) closeButton.current?.focus();
        }}
      >
        <Button ref={closeButton} variant="ghost" size="icon" aria-label="Close QR code" className="absolute top-3 right-3" onClick={onClose}>
          <X />
        </Button>
        <h2 className="text-2xl font-semibold">Table {target.label}</h2>
        <QueryBoundary query={qr} rows={3}>
          {(data) => <Card qr={data} canReplace={canReplace} reduced={reduced === true} />}
        </QueryBoundary>
        {actions && <div className="mt-3 flex flex-wrap justify-center gap-2 border-t pt-3">{actions}</div>}
      </motion.div>
    </div>
  );
}

function Card({ qr, canReplace, reduced }: { qr: TableQr; canReplace: boolean; reduced: boolean }) {
  const replace = useReplaceQr(qr.tableId);
  const place = `${qr.seats} seats · ${qr.area}`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{place}</p>
      <div className="relative mx-auto w-64 max-w-full">
        {/* Rings ripple out from the middle as the code unfolds. */}
        {!reduced && [0, 1].map((ring) => (
          <motion.span
            key={ring}
            aria-hidden
            className="absolute inset-0 rounded-full border-2 border-primary"
            initial={{ scale: 0, opacity: 0.8 }}
            animate={{ scale: 1.5, opacity: 0 }}
            transition={{ duration: 0.9, delay: 0.15 + ring * 0.18, ease: 'easeOut' }}
          />
        ))}
        <motion.div
          key={qr.imageUrl}
          className="rounded-2xl bg-white p-3 shadow-inner"
          initial={reduced ? { opacity: 0 } : { clipPath: 'circle(0% at 50% 50%)' }}
          animate={reduced ? { opacity: 1 } : { clipPath: 'circle(75% at 50% 50%)' }}
          transition={{ duration: 0.6, delay: 0.2, ease: 'easeOut' }}
        >
          {/* Served by Cloudinary or inline: no Next.js image optimisation needed. */}
          <Image unoptimized src={qr.imageUrl} alt={`QR code for table ${qr.label}`} width={512} height={512} className="h-auto w-full" />
        </motion.div>
      </div>
      <p className="text-sm font-medium">Scan to order and pay</p>
      <p className="truncate text-xs text-muted-foreground" title={qr.url}>{qr.url}</p>
      <ToneBadge tone={qr.storage === 'CLOUDINARY' ? 'success' : 'neutral'}>{qr.storage === 'CLOUDINARY' ? 'Picture stored on Cloudinary' : 'Picture saved in the database'}</ToneBadge>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" size="sm" onClick={() => void downloadImage(qr.imageUrl, `table-${qr.label}-qr.png`)}><Download /> Download</Button>
        <Button variant="outline" size="sm" onClick={() => printCard(qr.imageUrl, `Table ${qr.label}`, place)}><Printer /> Print</Button>
        <CopyButton value={qr.url} label="Copy link" />
        {canReplace && (
          <ConfirmDialog
            trigger={<Button variant="ghost" size="sm"><RefreshCw /> New code</Button>}
            title={`Replace the code of table ${qr.label}?`}
            description="Every printed copy of the current code stops working immediately. Print the new one afterwards."
            confirmLabel="Replace code"
            destructive
            pending={replace.isPending}
            onConfirm={() => replace.mutate()}
          />
        )}
      </div>
    </div>
  );
}
