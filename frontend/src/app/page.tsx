import { ChefHat, QrCode, Receipt, ScanLine, Users, Zap } from 'lucide-react';
import Link from 'next/link';
import { Backdrop } from '@/components/shared/backdrop';
import { FadeIn } from '@/components/shared/fade-in';
import { Logo } from '@/components/shared/logo';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ROUTES } from '@/config/routes';
import { cn } from '@/lib/utils';

const FEATURES = [
  { icon: ScanLine, title: 'Scan and order', text: 'Guests scan the table QR code and order from their own phone. No app, no account.' },
  { icon: ChefHat, title: 'Live kitchen display', text: 'Tickets reach the right station the second an order is approved, with allergy alerts.' },
  { icon: Users, title: 'Safe for every guest', text: 'Allergies and diets are checked on every dish, so nobody is served something unsafe.' },
  { icon: Receipt, title: 'Split the bill', text: 'Everyone claims what they ate and pays their own share, in cash or by card.' },
] as const;

export default function HomePage() {
  return (
    <div className="relative flex min-h-screen flex-col">
      <Backdrop />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5">
        <Logo />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href={ROUTES.login} className={buttonVariants({ variant: 'outline' })}>Staff sign in</Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4">
        <FadeIn className="mx-auto max-w-3xl py-16 text-center sm:py-24">
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
            <Zap className="size-3.5 text-primary" /> QR ordering, kitchen display and split billing
          </span>
          <h1 className="mt-6 text-balance text-4xl font-semibold tracking-tight sm:text-6xl">
            From the first scan to the <span className="text-primary">last split</span>.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-pretty text-lg text-muted-foreground">
            TableSync connects the table, the waiter and the kitchen in real time, so service is faster and every plate is safe.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={ROUTES.scan} className={cn(buttonVariants({ size: 'lg' }), 'h-11 px-5 text-base')}>
              <ScanLine /> Scan a table code
            </Link>
            <Link href={ROUTES.tableEntry('demo-cafe', 'DEMO-CLIFTON-T1')} className={cn(buttonVariants({ size: 'lg', variant: 'outline' }), 'h-11 px-5 text-base')}>
              <QrCode /> Try the demo table
            </Link>
            <Link href={ROUTES.login} className={cn(buttonVariants({ size: 'lg', variant: 'outline' }), 'h-11 px-5 text-base')}>
              Open the staff app
            </Link>
          </div>
        </FadeIn>

        <section className="grid gap-4 pb-20 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }, index) => (
            <FadeIn key={title} index={index + 2}>
              <Card className="h-full transition-shadow hover:shadow-lg hover:shadow-primary/10">
                <CardContent className="space-y-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </span>
                  <h2 className="font-medium">{title}</h2>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </CardContent>
              </Card>
            </FadeIn>
          ))}
        </section>
      </main>
    </div>
  );
}
