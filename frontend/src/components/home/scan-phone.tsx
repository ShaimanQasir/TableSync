import Image from 'next/image';
import { cn } from '@/lib/utils';
import { DemoQr } from './demo-qr';
import { PhoneFrame } from './phone-frame';

const CORNERS = ['left-[42px] top-[121px] border-l-[3px] border-t-[3px]', 'right-[42px] top-[121px] border-r-[3px] border-t-[3px]', 'bottom-[283px] left-[42px] border-b-[3px] border-l-[3px]', 'bottom-[283px] right-[42px] border-b-[3px] border-r-[3px]'];

/** The first step: the phone camera has found the code on a table. */
export function ScanPhone({ className }: { className?: string }) {
  return (
    <PhoneFrame label="Phone scanning the code on table T1" className={className}>
      <Image src="/home/table.jpg" alt="" fill sizes="288px" className="scale-105 object-cover blur-[3px]" />
      <div className="absolute inset-0 bg-[#0a0906]/55" />
      <p className="absolute inset-x-0 top-12 text-center text-[13px]">Point at the code on your table</p>
      <DemoQr className="absolute left-[59px] top-[138px]" />
      {CORNERS.map((corner) => (
        <span key={corner} className={cn('absolute size-8 border-[#d9bc84]', corner)} />
      ))}
      <div className="absolute inset-x-0 bottom-0 bg-[#0f0d0b] px-[22px] pb-7 pt-6">
        <p className="text-xs text-[#d9bc84]">Code found</p>
        <p className="mt-1.5 font-(family-name:--font-home-display) text-2xl">Table T1</p>
        <p className="mt-1 text-xs text-[#b9b0a2]">Demo Cafe, Clifton</p>
        <p className="mt-[18px] flex h-12 items-center justify-center bg-[#f2ecdf] text-[13px] font-semibold text-[#0f0d0b]">Open the menu</p>
      </div>
    </PhoneFrame>
  );
}
