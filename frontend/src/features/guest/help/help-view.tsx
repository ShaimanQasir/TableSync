'use client';

import { BellRing, DoorOpen, GlassWater, HandHelping, Receipt, Settings2, Utensils, Wifi } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { CallKind } from '@tablesync/contracts';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { CopyButton } from '@/components/shared/copy-button';
import { CodeChips } from '@/components/shared/allergen-chips';
import { LoadingButton } from '@/components/shared/loading-button';
import { PageHeader } from '@/components/shared/page-header';
import { ToneBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { PreferencePicker } from '@/features/guest/preference-picker';
import { ROUTES } from '@/config/routes';
import { useCallStaff, useGuestCalls, useGuestSession, useReference, useSavePreferences } from '@/hooks/use-guest-data';
import { formatTime, humanize } from '@/lib/format';
import { useCartStore } from '@/stores/cart-store';
import { useGuestStore } from '@/stores/guest-store';

const CALLS: { kind: CallKind; label: string; icon: typeof BellRing }[] = [
  { kind: 'WATER', label: 'Water', icon: GlassWater },
  { kind: 'CUTLERY', label: 'Cutlery', icon: Utensils },
  { kind: 'BILL', label: 'Bring the bill', icon: Receipt },
  { kind: 'ASSISTANCE', label: 'I need help', icon: HandHelping },
];

export function HelpView() {
  const router = useRouter();
  const wifi = useGuestStore((s) => s.join?.branch.wifi);
  const call = useCallStaff();
  const calls = useGuestCalls();
  const session = useGuestSession();

  return (
    <>
      <PageHeader title="Need something?" description="Tap and a waiter will come to your table." />
      <div className="grid grid-cols-2 gap-3">
        {CALLS.map(({ kind, label, icon: Icon }) => (
          <LoadingButton key={kind} variant="outline" className="h-20 flex-col gap-2 rounded-2xl text-sm" loading={call.isPending && call.variables?.kind === kind} disabled={call.isPending} onClick={() => call.mutate({ kind })}>
            <Icon className="size-6 text-primary" /> {label}
          </LoadingButton>
        ))}
      </div>

      {(calls.data?.length ?? 0) > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Your requests</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {calls.data?.slice(0, 5).map((c) => (
                <li key={c.id} className="flex items-center justify-between">
                  <span>{humanize(c.kind)} · {formatTime(c.createdAt)}</span>
                  <ToneBadge tone={c.resolvedAt ? 'success' : c.claimedAt ? 'info' : 'warning'}>{c.resolvedAt ? 'Done' : c.claimedAt ? 'On the way' : 'Waiting'}</ToneBadge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {wifi?.ssid && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Wifi className="size-4 text-primary" /> Guest Wi-Fi</CardTitle></CardHeader>
          <CardContent className="flex items-center justify-between gap-3 text-sm">
            <div>
              <p className="font-medium">{wifi.ssid}</p>
              {wifi.password && <p className="font-mono text-muted-foreground">{wifi.password}</p>}
            </div>
            {wifi.password && <CopyButton value={wifi.password} label="Copy password" />}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between"><CardTitle className="text-base">Allergies and diets</CardTitle><PreferencesDialog /></CardHeader>
        <CardContent className="space-y-2">
          <CodeChips codes={session.data?.guest.allergens ?? []} danger={session.data?.guest.allergens} emptyLabel="No allergies saved" />
          <CodeChips codes={session.data?.guest.diets ?? []} />
        </CardContent>
      </Card>

      <ConfirmDialog
        trigger={<Button variant="ghost" className="w-full text-muted-foreground"><DoorOpen /> Leave this table</Button>}
        title="Leave this table?"
        description="Your cart on this phone is cleared. Scan the QR code again to rejoin, and your seat is kept."
        confirmLabel="Leave"
        onConfirm={() => {
          const entry = useGuestStore.getState().lastEntryPath;
          useCartStore.getState().finishSubmit();
          useGuestStore.getState().end();
          router.replace(entry ?? ROUTES.home);
        }}
      />
    </>
  );
}

function PreferencesDialog() {
  const [open, setOpen] = useState(false);
  const session = useGuestSession();
  const reference = useReference();
  const save = useSavePreferences();
  const [allergens, setAllergens] = useState<string[]>([]);
  const [diets, setDiets] = useState<string[]>([]);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (next) { setAllergens(session.data?.guest.allergens ?? []); setDiets(session.data?.guest.diets ?? []); } setOpen(next); }}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}><Settings2 /> Edit</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Allergies and diets</DialogTitle>
          <DialogDescription>The menu hides what you cannot eat, and the kitchen is warned.</DialogDescription>
        </DialogHeader>
        <PreferencePicker title="I am allergic to" tone="danger" options={(reference.data?.allergens ?? []).map((a) => a.code)} selected={allergens} onChange={setAllergens} />
        <PreferencePicker title="I follow" options={(reference.data?.diets ?? []).map((d) => d.code)} selected={diets} onChange={setDiets} />
        <LoadingButton loading={save.isPending} onClick={() => save.mutate({ allergens, diets }, { onSuccess: () => setOpen(false) })}>Save</LoadingButton>
      </DialogContent>
    </Dialog>
  );
}
