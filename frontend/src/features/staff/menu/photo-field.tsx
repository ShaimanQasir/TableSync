'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { DishPhoto } from '@/components/shared/dish-photo';
import { Button } from '@/components/ui/button';
import { shrinkPhoto } from '@/lib/image';
import { notify } from '@/lib/notify';

/** Choose, preview or remove a dish's picture. Nothing is uploaded until the dish is saved. */
export function PhotoField({ src, name, onChange }: { src: string | null; name: string; onChange: (next: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);

  const pick = async (field: HTMLInputElement) => {
    const file = field.files?.[0];
    // Cleared after reading, so choosing the same file again still counts as a change.
    field.value = '';
    if (!file) return;
    try {
      onChange(await shrinkPhoto(file));
    } catch (error) {
      notify.info((error as Error).message);
    }
  };

  return (
    <div className="space-y-2">
      <DishPhoto src={src} name={name || 'the new dish'} className="h-40 w-full rounded-2xl sm:h-56" />
      <input ref={input} type="file" accept="image/*" className="hidden" aria-label="Dish photo file" onChange={(e) => void pick(e.target)} />
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}><ImagePlus /> {src ? 'Change photo' : 'Add photo'}</Button>
        {src && <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}><Trash2 className="text-destructive" /> Remove photo</Button>}
      </div>
    </div>
  );
}
