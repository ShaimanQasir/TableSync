/** Soft saffron glow and a faint grid behind hero sections and auth screens. Purely decorative. */
export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute -top-40 left-1/2 size-[42rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
      <div className="absolute -right-24 top-1/3 size-[26rem] rounded-full bg-chart-2/15 blur-3xl" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)] opacity-40" />
    </div>
  );
}
