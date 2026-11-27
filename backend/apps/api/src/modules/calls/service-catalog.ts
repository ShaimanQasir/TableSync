import type { CallKind } from '@tablesync/contracts';

/** Starter extras menu. Prices are in minor units; the server snapshots the displayed price on each request. */
const ITEMS = [
  { key: 'mineral-water', name: 'Mineral water', description: 'Still mineral water · 500 ml bottle', category: 'Water', kind: 'WATER', image: 'mineral-water', pkr: 15000, usd: 200 },
  { key: 'mineral-water-large', name: 'Mineral water · large', description: 'Still mineral water · 1.5 litre bottle', category: 'Water', kind: 'WATER', image: 'mineral-water', pkr: 25000, usd: 350 },
  { key: 'sparkling-water', name: 'Sparkling water', description: 'Refreshing sparkling water · 330 ml bottle', category: 'Water', kind: 'WATER', image: 'sparkling-water', pkr: 25000, usd: 300 },
  { key: 'tissues', name: 'Tissues', description: 'Soft paper tissues for your table', category: 'Table essentials', kind: 'OTHER', image: 'tissues', pkr: 0, usd: 0 },
  { key: 'spoon', name: 'Extra spoon', description: 'A clean stainless steel dinner spoon', category: 'Table essentials', kind: 'CUTLERY', image: 'spoon', pkr: 0, usd: 0 },
  { key: 'fork', name: 'Extra fork', description: 'A clean stainless steel dinner fork', category: 'Table essentials', kind: 'CUTLERY', image: 'fork', pkr: 0, usd: 0 },
  { key: 'knife', name: 'Extra knife', description: 'A clean stainless steel dinner knife', category: 'Table essentials', kind: 'CUTLERY', image: 'knife', pkr: 0, usd: 0 },
  { key: 'glass', name: 'Extra glass', description: 'An empty drinking glass', category: 'Table essentials', kind: 'OTHER', image: 'glass', pkr: 0, usd: 0 },
  { key: 'plate', name: 'Extra plate', description: 'A clean dinner plate for sharing', category: 'Table essentials', kind: 'OTHER', image: 'plate', pkr: 0, usd: 0 },
] as const;

export function serviceCatalog(currencyCode: string) {
  return ITEMS.map((item) => ({
    key: item.key, name: item.name, description: item.description, category: item.category,
    kind: item.kind as CallKind, imagePath: `/service-items/${item.image}.png`,
    unitPriceMinor: currencyCode === 'USD' ? item.usd : item.pkr,
  }));
}
