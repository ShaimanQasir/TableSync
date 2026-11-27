import { Figtree, Tenor_Sans } from 'next/font/google';

/** Typefaces of the home page only; the rest of the app keeps the fonts set in the root layout. */
export const displayFont = Tenor_Sans({ weight: '400', subsets: ['latin'], variable: '--font-home-display' });
export const textFont = Figtree({ subsets: ['latin'], variable: '--font-home-text' });
