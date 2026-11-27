import { Flame } from 'lucide-react';

export function SpiceLevel({ level }: { level: number }) {
  if (level === 0) return null;
  return (
    <span className="inline-flex" aria-label={`Spice level ${level} of 5`}>
      {Array.from({ length: level }, (_, i) => <Flame key={i} className="size-3.5 text-primary" />)}
    </span>
  );
}
