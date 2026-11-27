import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Backdrop } from '@/components/shared/backdrop';
import { FadeIn } from '@/components/shared/fade-in';
import { Logo } from '@/components/shared/logo';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/config/routes';
import { ScannerView } from '@/features/scanner/scanner-view';

export const metadata: Metadata = { title: 'Scan your table code' };

export default function ScanPage() {
  return (
    <main className="relative mx-auto flex min-h-screen w-full max-w-lg flex-col gap-6 px-4 py-5">
      <Backdrop />
      <header className="flex items-center justify-between">
        <Link href={ROUTES.home} aria-label="Back to the home page" className={buttonVariants({ variant: 'ghost', size: 'icon' })}><ArrowLeft /></Link>
        <Logo />
        <ThemeToggle />
      </header>
      <FadeIn className="space-y-6">
        <div className="space-y-1 text-center">
          <h1 className="text-xl uppercase tracking-[0.12em] sm:text-2xl">Scan your table code</h1>
          <p className="text-sm text-muted-foreground">Hold the QR code on your table inside the frame.</p>
        </div>
        <ScannerView />
      </FadeIn>
    </main>
  );
}
