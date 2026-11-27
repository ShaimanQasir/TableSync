'use client';

import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { ThemeProvider } from 'next-themes';
import type { ReactNode } from 'react';
import { AppUpdates } from '@/components/providers/app-updates';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { setupApp } from '@/lib/app-setup';
import { getQueryClient, persistOptions } from '@/lib/query-client';

// Runs on first import in the browser (and harmlessly on the server): the API client must be configured before any request.
setupApp();

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {/* Restores the data saved on this device (see lib/query-client.ts) before the first request goes out. */}
      <PersistQueryClientProvider client={getQueryClient()} persistOptions={persistOptions}>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="top-center" richColors closeButton />
        <AppUpdates />
      </PersistQueryClientProvider>
    </ThemeProvider>
  );
}
