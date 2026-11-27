import type { Metadata, Viewport } from 'next';
import { Figtree, Geist_Mono, Tenor_Sans } from 'next/font/google';
import { AppProviders } from '@/components/providers/app-providers';
import './globals.css';

const figtree = Figtree({ variable: '--font-figtree', subsets: ['latin'] });
const tenor = Tenor_Sans({ weight: '400', variable: '--font-tenor', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: { default: 'TableSync', template: '%s · TableSync' },
  description: 'Scan, order, split the bill. Live kitchen display and table management for restaurants.',
};

export const viewport: Viewport = { themeColor: '#0c0b08', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${figtree.variable} ${tenor.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
