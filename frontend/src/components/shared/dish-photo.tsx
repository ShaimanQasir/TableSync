import { UtensilsCrossed } from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

/** A dish's picture, or a warm placeholder when it has none. Give it a size through `className`. */
export function DishPhoto({ src, name, className }: { src: string | null; name: string; className?: string }) {
  return (
    <div className={cn('relative overflow-hidden bg-gradient-to-br from-primary/20 via-accent to-chart-3/25', className)}>
      {src ? (
        // Served by the API or Cloudinary and already shrunk on upload, so no further optimisation is needed.
        <Image unoptimized src={src} alt={`Photo of ${name}`} fill sizes="(max-width: 640px) 100vw, 400px" className="object-cover" />
      ) : (
        <UtensilsCrossed aria-hidden className="absolute top-1/2 left-1/2 size-1/3 max-h-10 max-w-10 -translate-x-1/2 -translate-y-1/2 text-primary/50" />
      )}
    </div>
  );
}
