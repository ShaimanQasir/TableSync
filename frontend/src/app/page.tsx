import type { Viewport } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { displayFont, textFont } from '@/components/home/fonts';
import { MenuPhone } from '@/components/home/menu-phone';
import { HomePoints } from '@/components/home/points';
import { ScanPhone } from '@/components/home/scan-phone';
import { ROUTES } from '@/config/routes';
import { demoTablePath } from '@/features/home/demo-table';
import { cn } from '@/lib/utils';

export const viewport: Viewport = { themeColor: '#0c0b08' };

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9bc84]';
const BUTTON = cn('flex h-[54px] items-center justify-center px-9 text-xs font-semibold uppercase tracking-[0.22em] transition-colors', FOCUS);

/** The public front page. It has one dark look in every theme, because it is built around a photograph of an evening room. */
export default function HomePage() {
  return (
    <main className={cn(displayFont.variable, textFont.variable, 'relative isolate flex min-h-svh flex-col overflow-hidden bg-[#0c0b08] font-(family-name:--font-home-text) text-[#f2ecdf] [color-scheme:dark]')}>
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[1080px] lg:h-full">
        <Image src="/home/interior.jpg" alt="" fill loading="eager" fetchPriority="high" sizes="(max-width: 1023px) 1600px, 100vw" className="object-cover object-[48%_50%] lg:object-[50%_55%]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,9,6,0.86)_0%,rgba(10,9,6,0.7)_45%,rgba(10,9,6,0.55)_70%,#0c0b08_100%)] lg:hidden" />
        <div className="absolute inset-0 hidden bg-[linear-gradient(90deg,rgba(10,9,6,0.92)_0%,rgba(10,9,6,0.74)_45%,rgba(10,9,6,0)_72%)] lg:block" />
        <div className="absolute inset-x-0 top-0 hidden h-60 bg-[linear-gradient(180deg,rgba(10,9,6,0.8),rgba(10,9,6,0))] lg:block" />
        <div className="absolute inset-x-0 bottom-0 hidden h-80 bg-[linear-gradient(0deg,rgba(10,9,6,0.94),rgba(10,9,6,0))] lg:block" />
      </div>

      <header className="mx-auto grid h-[72px] w-full max-w-[1440px] grid-cols-[1fr_auto] items-center px-6 lg:h-auto lg:grid-cols-[1fr_auto_1fr] lg:px-12 lg:pt-6 min-[90rem]:px-16">
        <span className="hidden lg:block" />
        <span className="font-(family-name:--font-home-display) text-[15px] uppercase tracking-[0.36em] lg:text-[19px] lg:tracking-[0.46em]">TableSync</span>
        <Link href={ROUTES.login} className={cn('flex min-h-11 items-center justify-self-end text-[13px] underline underline-offset-[6px]', FOCUS)}>
          Staff sign in
        </Link>
      </header>

      <div className="mx-auto grid w-full max-w-[1440px] flex-1 content-start justify-items-center gap-y-11 px-6 pb-12 pt-9 text-center lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-rows-[1fr_auto] lg:content-stretch lg:justify-items-start lg:gap-x-8 lg:px-12 lg:py-11 lg:text-left min-[90rem]:px-16">
        <div className="w-full max-w-[420px] sm:max-w-[640px] lg:col-start-1 lg:row-start-1 lg:max-w-none lg:self-center">
          <h1 className="font-(family-name:--font-home-display) text-[min(28px,7.4vw)] uppercase leading-[1.4] tracking-[0.1em] sm:text-[40px] lg:leading-[1.32] lg:tracking-[0.12em] xl:text-[min(3.47vw,50px)]">
            Every table,
            <br />
            perfectly timed
          </h1>
          <p className="mx-auto mt-[18px] max-w-[300px] text-[15px] leading-[1.75] text-[#d3cbbb] sm:max-w-[440px] lg:mx-0 lg:mt-7 lg:text-base">
            Scan the code on your table and the menu is in your hand. <span className="whitespace-nowrap">No app, no account.</span>
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center lg:mt-9 lg:justify-start lg:gap-4">
            <Link href={ROUTES.scan} className={cn(BUTTON, 'bg-[#f2ecdf] text-[#0c0b08] hover:bg-white')}>
              Scan your table
            </Link>
            <Link href={demoTablePath()} className={cn(BUTTON, 'border border-[#f2ecdf]/70 hover:bg-[#f2ecdf]/10')}>
              View demo
            </Link>
          </div>
        </div>

        <div className="flex items-start gap-[22px] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
          <ScanPhone className="hidden xl:mt-20 xl:block xl:[zoom:0.88] min-[90rem]:[zoom:1]" />
          <MenuPhone className="[zoom:0.94] lg:[zoom:1] xl:[zoom:0.88] min-[90rem]:[zoom:1]" />
        </div>

        <HomePoints className="w-full max-w-[420px] lg:col-start-1 lg:row-start-2 lg:max-w-[640px]" />
      </div>
    </main>
  );
}
