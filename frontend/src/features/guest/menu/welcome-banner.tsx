'use client';

import { ShieldCheck } from 'lucide-react';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import { PreferencesDialog } from '@/features/guest/preferences-dialog';
import { useGuestSession, useSavePreferences } from '@/hooks/use-guest-data';
import { useGuestStore } from '@/stores/guest-store';

/**
 * Scanning seats a guest without asking anything, so the one question that matters for safety is asked here, on the menu,
 * without blocking it. It disappears once answered and is not asked again on this phone.
 */
export function WelcomeBanner() {
  const session = useGuestSession();
  const answered = useGuestStore((s) => s.profile.allergens !== undefined);
  const save = useSavePreferences();
  if (answered || !session.data) return null;
  const { guest, table } = session.data;

  return (
    <section aria-label="Allergies" className="space-y-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
      <div className="flex gap-3">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
        <div>
          <p className="font-medium">You&apos;re at table {table.label} as {guest.displayName}</p>
          <p className="text-sm text-muted-foreground">Any allergies or diets we should know about?</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <PreferencesDialog trigger={<Button size="sm">Tell us</Button>} />
        <LoadingButton
          variant="outline"
          size="sm"
          loading={save.isPending}
          onClick={() => save.mutate({ allergens: [], diets: [] }, { onSuccess: () => useGuestStore.getState().saveProfile({ allergens: [], diets: [] }) })}
        >
          No allergies
        </LoadingButton>
      </div>
    </section>
  );
}
