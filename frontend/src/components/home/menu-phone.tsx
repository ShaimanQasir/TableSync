import Image from 'next/image';
import { PhoneFrame } from './phone-frame';

/** The second step: a dish on the guest's menu. */
export function MenuPhone({ className }: { className?: string }) {
  return (
    <PhoneFrame label="Phone showing the menu" className={className}>
      <Image src="/home/curry.jpg" alt="" width={288} height={312} sizes="390px" className="h-[312px] w-full object-cover" />
      <div className="px-5 pt-5">
        <p className="text-[11px] text-[#d9bc84]">Demo Cafe, table T1</p>
        <p className="mt-1.5 font-(family-name:--font-home-display) text-[22px]">Chicken Karahi</p>
        <p className="mt-1.5 text-xs leading-relaxed text-[#b9b0a2]">Wok-cooked chicken with tomato, ginger and green chili.</p>
        <p className="mt-3 flex justify-between border-t border-[#332e28] pt-3 text-xs">
          <span className="text-[#b9b0a2]">Contains milk</span>
          <span>Rs 1,450</span>
        </p>
      </div>
      <p className="absolute inset-x-[18px] bottom-[22px] flex h-12 items-center justify-center bg-[#f2ecdf] text-[13px] font-semibold text-[#0f0d0b]">Add to order</p>
    </PhoneFrame>
  );
}
