'use client';

import { Banknote, ClipboardList, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { Money } from '@/components/shared/money';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { StatCard } from '@/components/shared/stat-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useReports } from '@/hooks/use-staff-data';
import { formatMoney, isoDay } from '@/lib/format';

const RANGES = { '7': 'Last 7 days', '30': 'Last 30 days' } as const;

export function ReportsBoard() {
  const { restaurantId, restaurant } = useStaffContext();
  const [days, setDays] = useState<keyof typeof RANGES>('7');
  const reports = useReports(restaurantId, isoDay(Number(days) - 1), isoDay());
  const currency = restaurant?.currencyCode;

  return (
    <>
      <PageHeader
        title="Reports"
        description="Sales and best sellers across all branches."
        actions={
          <Tabs value={days} onValueChange={(value) => setDays(value as keyof typeof RANGES)}>
            <TabsList>
              {Object.entries(RANGES).map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}
            </TabsList>
          </Tabs>
        }
      />
      <QueryBoundary query={reports}>
        {({ sales, best }) => {
          if (sales.length === 0) return <EmptyState icon={ClipboardList} title="No sales in this period" description="Sales appear here once orders are approved." />;
          const byDay = new Map<string, number>();
          for (const row of sales) byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.grossMinor);
          const perDay = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b));
          const peak = Math.max(...byDay.values());
          const topSeller = Math.max(...best.map((b) => b.quantity), 1);
          return (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard icon={Banknote} label="Gross sales" value={formatMoney(sales.reduce((s, r) => s + r.grossMinor, 0), currency)} />
                <StatCard icon={ClipboardList} label="Orders" value={String(sales.reduce((s, r) => s + r.orders, 0))} />
                <StatCard icon={ShoppingBag} label="Items sold" value={String(sales.reduce((s, r) => s + r.itemsSold, 0))} />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader><CardTitle className="text-base">Sales by day</CardTitle></CardHeader>
                  <CardContent className="space-y-2">
                    {perDay.map(([day, minor]) => (
                      <div key={day} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-sm">
                        <span className="text-muted-foreground">{day}</span>
                        <div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(minor / peak) * 100}%` }} /></div>
                        <Money minor={minor} currency={currency} className="tabular-nums" />
                      </div>
                    ))}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader><CardTitle className="text-base">Best sellers</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    {best.map((dish) => (
                      <div key={dish.dishId} className="space-y-1">
                        <div className="flex justify-between text-sm"><span className="font-medium">{dish.dishName}</span><span className="text-muted-foreground">{dish.quantity} sold · <Money minor={dish.revenueMinor} currency={currency} /></span></div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-chart-2" style={{ width: `${(dish.quantity / topSeller) * 100}%` }} /></div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </>
          );
        }}
      </QueryBoundary>
    </>
  );
}
