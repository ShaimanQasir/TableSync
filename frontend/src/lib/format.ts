/** Money is an integer in minor units (paisa); never a float. `145000` with two minor digits is Rs 1,450.00. */
export function formatMoney(minor: number, currency = 'PKR', minorUnit = 2): string {
  return new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: minorUnit,
  }).format(minor / 10 ** minorUnit);
}

/** `WHEAT_GLUTEN` becomes `Wheat gluten`. Labels for codes come from here until real translation files exist. */
export function humanize(code: string): string {
  const text = code.toLowerCase().replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const formatTime = (iso: string): string => new Date(iso).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' });

export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return minutes < 1 ? `${seconds}s` : `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`;
}

/** `2026-11-25` for a date `daysAgo` days before today, in the browser's own calendar. */
export function isoDay(daysAgo = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export const basisPoints = (bp: number): string => `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 1)}%`;

/** Reads what a person types as a price ("1,450" or "1450.50") into minor units; nothing if it is not a price. */
export function parsePrice(text: string, minorUnit = 2): number | null {
  const clean = text.replace(/[,\s]/g, '');
  if (!/^\d{1,7}(\.\d*)?$/.test(clean)) return null;
  const [whole, fraction = ''] = clean.split('.');
  if (fraction.length > minorUnit) return null;
  return Number(whole) * 10 ** minorUnit + Number(fraction.padEnd(minorUnit, '0') || 0);
}

/** The editable form of an amount in minor units: 145050 becomes "1450.5". */
export const priceText = (minor: number, minorUnit = 2): string => String(minor / 10 ** minorUnit);
