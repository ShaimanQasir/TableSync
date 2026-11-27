'use client';

import { ChefHat, Pencil } from 'lucide-react';
import { useState } from 'react';
import { AddTile } from '@/components/shared/add-tile';
import { NameDialog } from '@/components/shared/name-dialog';
import { RemoveButton } from '@/components/shared/remove-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useStationActions, type MenuData } from '@/hooks/use-menu-admin';
import type { Station } from '@/api';

export const STATION_FIELD = { description: 'The kitchen screen groups tickets by who cooks them.', label: 'Station name', placeholder: 'Grill' };

/** Where in the kitchen each dish is cooked. */
export function StationsTab({ data, restaurantId }: { data: MenuData; restaurantId: string }) {
  const actions = useStationActions(restaurantId);
  const [editing, setEditing] = useState<Station | 'new' | null>(null);
  const renaming = editing && editing !== 'new' ? editing : null;
  const close = () => setEditing(null);

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {data.stations.map((station) => {
        const cooks = data.dishes.filter((d) => !d.archived && d.stationId === station.id).length;
        return (
          <Card key={station.id} role="group" aria-label={station.name}>
            <CardContent className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-accent text-accent-foreground"><ChefHat className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{station.name}</p>
                <p className="text-xs text-muted-foreground">Cooks {cooks} dish{cooks === 1 ? '' : 'es'}</p>
              </div>
              <Button variant="ghost" size="icon-sm" aria-label={`Rename station ${station.name}`} onClick={() => setEditing(station)}><Pencil /></Button>
              <RemoveButton
                label={`Remove station ${station.name}`}
                description="It leaves the kitchen screen."
                confirmLabel="Remove station"
                blockedReason={cooks ? 'Dishes are still cooked here' : undefined}
                onConfirm={() => actions.remove.mutate(station.id)}
              />
            </CardContent>
          </Card>
        );
      })}
      <AddTile label="Add station" className="min-h-20" onClick={() => setEditing('new')} />
      {editing && (
        <NameDialog
          title={renaming ? 'Rename station' : 'New kitchen station'}
          {...STATION_FIELD}
          submitLabel={renaming ? 'Save' : 'Create station'}
          initialName={renaming?.name}
          pending={actions.create.isPending || actions.rename.isPending}
          onClose={close}
          onSubmit={(name) => {
            if (renaming) actions.rename.mutate({ stationId: renaming.id, name }, { onSuccess: close });
            else actions.create.mutate(name, { onSuccess: close });
          }}
        />
      )}
    </div>
  );
}
