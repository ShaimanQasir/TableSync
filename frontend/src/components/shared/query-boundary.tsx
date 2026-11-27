import { AlertTriangle, CloudOff, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ApiError } from '@/api';

interface QueryLike<T> {
  data: T | undefined;
  isLoading: boolean;
  error: Error | null;
  /** TanStack Query's `paused`: the request waits for the device to come back online. */
  fetchStatus?: 'fetching' | 'paused' | 'idle';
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
  if (query.data === undefined && query.fetchStatus === 'paused') {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-card px-6 py-10 text-center" role="status">
        <CloudOff className="size-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">You are offline. This loads as soon as you are connected.</p>
      </div>
    );
  }
  // Data already on screen (or saved on the device) stays visible when a refresh fails; the connection banner explains why.
  if (query.data !== undefined) return <>{children(query.data)}</>;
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
