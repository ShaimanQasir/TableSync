import { QueryClient } from '@tanstack/react-query';
import { isApiError } from '@/api';

/** A final answer from the server (4xx) is never retried; network trouble and 5xx are, a couple of times. */
const retry = (failures: number, error: unknown): boolean => failures < 2 && isApiError(error) && error.retryable;

export const createQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: { staleTime: 15_000, retry, refetchOnWindowFocus: true },
      mutations: { retry: false },
    },
  });
