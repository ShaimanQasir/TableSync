'use client';

import { Printer, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { CopyButton } from '@/components/shared/copy-button';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useQrCards } from '@/hooks/use-staff-data';

/** One printable card per table. Each QR code opens that table's guest page. */
export function QrBoard() {
  const { branchId, restaurant } = useStaffContext();
  const cards = useQrCards(branchId);

  return (
    <>
      <PageHeader
        title="Tables & QR codes"
        description="Print these cards and place one on every table."
        actions={<Button onClick={() => window.print()}><Printer /> Print cards</Button>}
      />
      <QueryBoundary query={cards}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState icon={QrCode} title="No tables yet" />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 print:grid-cols-3">
              {items.map((card, index) => (
                <FadeIn key={card.tableId} index={index}>
                  <Card className="break-inside-avoid">
                    <CardContent className="flex flex-col items-center gap-3 text-center">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">{restaurant?.name} · {card.area}</p>
                      <QRCodeSVG value={card.url} size={148} marginSize={1} className="rounded-lg" />
                      <p className="text-lg font-semibold">Table {card.label}</p>
                      <p className="text-xs text-muted-foreground">Scan to order and pay</p>
                      <div className="print:hidden"><CopyButton value={card.url} label="Copy link" /></div>
                    </CardContent>
                  </Card>
                </FadeIn>
              ))}
            </div>
          )
        }
      </QueryBoundary>
    </>
  );
}
