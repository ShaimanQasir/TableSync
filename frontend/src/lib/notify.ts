import { toast } from 'sonner';
import type { ApiError } from '@/api';

/** The one place toasts are raised (shadcn's Sonner). The same text never stacks: a repeat replaces the visible toast. */
export const notify = {
  success: (message: string) => toast.success(message, { id: `ok:${message}` }),
  error: (error: ApiError) => {
    const wait = error.retryAfterSec ? ` Try again in ${error.retryAfterSec}s.` : '';
    toast.error(`${error.message}${wait}`, { id: `err:${error.code}:${error.message}` });
  },
  /** A problem the app detected itself, with no server error behind it. */
  alert: (message: string) => toast.error(message, { id: `alert:${message}` }),
  info: (message: string) => toast.info(message, { id: `info:${message}` }),
};
