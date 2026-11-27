import { cn } from '@/lib/utils';

const POINTS = [
  { title: 'Order from the seat', text: 'A waiter approves it first.' },
  { title: 'Cook in order', text: 'Tickets reach the right station.' },
  { title: 'Safe for every guest', text: 'Allergies and diets are checked on every dish.' },
  { title: 'Settle fairly', text: 'Everyone pays for what they ate.' },
] as const;

/** What the platform does, as ruled entries: stacked on small screens, two by two beside the phones. */
export function HomePoints({ className }: { className?: string }) {
  return (
    <ul className={cn('grid text-left lg:grid-cols-2 lg:gap-x-8 lg:gap-y-5', className)}>
      {POINTS.map(({ title, text }) => (
        <li key={title} className="border-t border-[#f2ecdf]/25 py-5 last:border-b lg:pb-0 lg:pt-4 lg:last:border-b-0">
          <h2 className="font-(family-name:--font-home-display) text-xl lg:text-[17px]">{title}</h2>
          <p className="mt-2 text-sm leading-[1.7] text-[#c2baa9] lg:mt-1.5 lg:text-[13px]">{text}</p>
        </li>
      ))}
    </ul>
  );
}
