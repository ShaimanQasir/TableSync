import { ImageResponse } from 'next/og';

/** The brand colour (also the theme colour of the installed app). */
export const BRAND_COLOR = '#0c0b08';

/**
 * The app icon: crossed utensils on the brand colour, drawn at build time so no image files are kept by hand.
 * `maskable` fills the whole square and keeps the mark inside the centre safe zone, as Android crops icons into shapes.
 */
export function brandIcon(size: number, { maskable = false }: { maskable?: boolean } = {}): ImageResponse {
  const mark = Math.round(size * (maskable ? 0.46 : 0.58));
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: BRAND_COLOR, borderRadius: maskable ? 0 : size * 0.22 }}>
        <svg width={mark} height={mark} viewBox="0 0 24 24" fill="none" stroke="#d9bc84" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8" />
          <path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7" />
          <path d="m2.1 21.8 6.4-6.3" />
          <path d="m19 5-7 7" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
