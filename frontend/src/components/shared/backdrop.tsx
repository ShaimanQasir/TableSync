import Image from 'next/image';

/**
 * The evening room behind the sign-in, scan and table screens. Purely decorative.
 * The light theme veils it much more heavily, so that dark text stays readable over the dark photograph.
 */
export function Backdrop() {
  return (
    <div aria-hidden data-testid="photo-backdrop" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <Image src="/home/interior.jpg" alt="" fill sizes="(max-width: 1023px) 1600px, 100vw" className="object-cover" />
      <div className="absolute inset-0 bg-background/95 dark:bg-background/80" />
    </div>
  );
}
