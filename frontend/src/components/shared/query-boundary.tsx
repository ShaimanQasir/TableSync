import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ApiError } from '@/api';

interface QueryLike<T> {
  data: T | undefined;
  isLoading: boolean;
  error: Error | null;
  refetch: () => unknown;
}

/** One place that decides what a screen shows while its data loads, fails, or arrives. */
export function QueryBoundary<T>({ query, rows = 3, children }: { query: QueryLike<T>; rows?: number; children: (data: T) => ReactNode }) {
  if (query.isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    );
  }
  if (query.error || query.data === undefined) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-10 text-center" role="alert">
        <AlertTriangle className="size-8 text-destructive" />
        <p className="text-sm text-muted-foreground">{(query.error as ApiError | null)?.message ?? 'Something went wrong.'}</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          <RefreshCw /> Try again
        </Button>
      </div>
    );
  }
  return <>{children(query.data)}</>;
}
