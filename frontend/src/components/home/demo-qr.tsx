'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { demoTableUrl } from '@/features/home/demo-table';
import { cn } from '@/lib/utils';

/**
 * A real code for the demo table, drawn in the browser so that it carries the address the visitor is on:
 * a phone that can reach that address can scan it straight off the screen. An empty card holds its place until then.
 */
export function DemoQr({ className }: { className?: string }) {
  const [src, setSrc] = useState<string>();

  useEffect(() => {
    let active = true;
    import('qrcode')
      .then(({ toString: toSvg }) => toSvg(demoTableUrl(window.location.origin), { type: 'svg', margin: 4, errorCorrectionLevel: 'M', color: { dark: '#0c0b08', light: '#f2ecdf' } }))
      .then((svg) => {
        if (active) setSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
      })
      // The code is part of an illustration: if it cannot be drawn, the empty card stays.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <div data-testid="demo-qr" className={cn('size-[170px] bg-[#f2ecdf]', className)}>
      {src && <Image src={src} alt="" width={170} height={170} unoptimized />}
    </div>
  );
}
