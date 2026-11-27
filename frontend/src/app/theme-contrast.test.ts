import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, 'globals.css'), 'utf8');

type Rgb = [number, number, number];

/** The hex colour tokens declared in one top-level block of the stylesheet. */
function tokens(selector: ':root' | '.dark'): Map<string, Rgb> {
  const block = new RegExp(`^${selector.replace('.', '\\.')} \\{([\\s\\S]*?)^\\}`, 'm').exec(css)?.[1] ?? '';
  const found = new Map<string, Rgb>();
  for (const [, name, hex] of block.matchAll(/--([a-z0-9-]+):\s*#([0-9a-f]{6});/g)) {
    found.set(name, [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb);
  }
  return found;
}

const luminance = (colour: Rgb) => {
  const [r, g, b] = colour.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: Rgb, b: Rgb) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

/** A colour laid over another at the given opacity, as `bg-warning/15` does on a card. */
const tint = (over: Rgb, under: Rgb, opacity: number) => over.map((c, i) => Math.round(c * opacity + under[i] * (1 - opacity))) as Rgb;

const PAIRS: [text: string, surface: string][] = [
  ['foreground', 'background'], ['foreground', 'card'], ['popover-foreground', 'popover'],
  ['muted-foreground', 'background'], ['muted-foreground', 'card'], ['muted-foreground', 'muted'],
  ['primary-foreground', 'primary'], ['secondary-foreground', 'secondary'], ['accent-foreground', 'accent'],
  ['brand', 'background'], ['brand', 'card'], ['background', 'destructive'],
  ['sidebar-foreground', 'sidebar'],
];
const STATUS = ['brand', 'success', 'warning', 'info', 'destructive'];

describe.each([
  { theme: 'light', selector: ':root' as const, spec: { background: [244, 239, 228], foreground: [23, 19, 15], brand: [122, 92, 36] } },
  { theme: 'dark', selector: '.dark' as const, spec: { background: [12, 11, 8], foreground: [242, 236, 223], brand: [217, 188, 132] } },
])('the $theme theme', ({ selector, spec }) => {
  const theme = tokens(selector);
  const colour = (name: string) => {
    const found = theme.get(name);
    if (!found) throw new Error(`--${name} is not declared as a hex colour in ${selector}`);
    return found;
  };

  it('uses the colours of the design', () => {
    for (const [name, rgb] of Object.entries(spec)) expect(colour(name), name).toEqual(rgb);
  });

  it.each(PAIRS)('keeps %s readable on %s', (text, surface) => {
    expect(contrast(colour(text), colour(surface))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(STATUS)('keeps a %s status label readable on its own tint', (name) => {
    expect(contrast(colour(name), tint(colour(name), colour('card'), 0.15))).toBeGreaterThanOrEqual(4.5);
  });
});
