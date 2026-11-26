'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useQrCards } from '@/hooks/use-staff-data';

/**
 * The cards of every table, laid out for paper (invisible on screen). Mounting it loads the cards, waits for each picture,
 * opens the print dialog once and calls `onDone`.
 */
export function PrintSheet({ branchId, restaurantName, onDone }: { branchId: string; restaurantName: string; onDone: () => void }) {
  const cards = useQrCards(branchId, true);
  const [loaded, setLoaded] = useState(0);
  const total = cards.data?.length;

  useEffect(() => {
    if (cards.isError || total === 0) onDone();
    else if (total !== undefined && loaded >= total) {
      window.print();
      onDone();
    }
  }, [cards.isError, loaded, total, onDone]);

  return (
    <div className="hidden grid-cols-3 gap-4 print:grid">
      {cards.data?.map((card) => (
        <div key={card.tableId} className="flex break-inside-avoid flex-col items-center gap-1 rounded-xl border p-3 text-center text-black">
          <p className="text-xs uppercase tracking-wide">{restaurantName} · {card.area}</p>
          {/* Loaded eagerly: a lazy image that is off screen would never load and printing would never start. */}
          <Image unoptimized loading="eager" src={card.imageUrl} alt={`QR code for table ${card.label}`} width={512} height={512} className="h-auto w-full" onLoad={() => setLoaded((n) => n + 1)} />
          <p className="text-lg font-semibold">Table {card.label}</p>
          <p className="text-xs">Scan to order and pay</p>
        </div>
      ))}
    </div>
  );
}
