import type { CallKind, PaymentMethod, PaymentState, SERVICE_ITEM_KEYS } from '@tablesync/contracts';

export interface ServiceCatalogItem {
  key: (typeof SERVICE_ITEM_KEYS)[number];
  name: string;
  description: string;
  category: string;
  kind: CallKind;
  imagePath: string;
  unitPriceMinor: number;
}

export interface ServiceCatalog {
  currencyCode: string;
  items: ServiceCatalogItem[];
}

export interface TableLanding {
  table: { id: string; label: string };
  branch: { id: string; name: string; selfOpenSessions: boolean };
  restaurant: RestaurantSummary;
  sessionOpen: boolean;
}

export interface RestaurantSummary {
  id: string;
  slug: string;
  name: string;
  defaultLocaleCode: string;
  currencyCode: string;
}

export interface WifiCard {
  ssid: string | null;
  password: string | null;
}

export interface GuestJoin {
  token: string;
  guest: { id: string; displayName: string; seatNo: number };
  session: { id: string };
  table: { id: string; label: string };
  branch: { id: string; name: string; wifi: WifiCard; gamesEnabled?: boolean };
  restaurant: RestaurantSummary;
}

export interface GuestSession {
  guest: { id: string; displayName: string; seatNo: number; allergens: string[]; diets: string[] };
  session: { id: string; open: boolean };
  table: { id: string; label: string };
  branch: { id: string; name: string; wifi: WifiCard };
  restaurant: RestaurantSummary;
}

export interface MenuIngredient {
  id: string;
  name: string;
  isRemovable: boolean;
  allergens: string[];
  dietConflicts: string[];
}

export interface MenuDish {
  id: string;
  name: string;
  description: string | null;
  priceMinor: number;
  spiceLevel: number;
  serves: number;
  caloriesKcal: number | null;
  prepMinutes: number | null;
  imagePath: string | null;
  available: boolean;
  allergens: { code: string; avoidable: boolean }[];
  dietConflicts: { code: string; avoidable: boolean }[];
  suitableDiets: string[];
  ingredients: MenuIngredient[];
}

export interface Menu {
  restaurant: { id: string; slug: string; name: string; currencyCode: string; minorUnit: number; defaultLocale: string; locales: string[] };
  branch: { id: string; name: string };
  locale: string;
  categories: { id: string; name: string; dishes: MenuDish[] }[];
}

export interface Recommendation {
  dishId: string;
  name: string;
  priceMinor: number;
  spiceLevel: number;
  serves: number;
  caloriesKcal: number | null;
  prepMinutes: number | null;
  score: number;
  reasons: string[];
}

export interface Recommendations {
  profile: { allergens: string[]; diets: string[] };
  excluded: { unsafe: number; overBudget: number; tooSpicy: number };
  recommendations: Recommendation[];
}

export interface BillTotals {
  subtotalMinor: number;
  serviceMinor: number;
  taxMinor: number;
  totalMinor: number;
}

export interface BillGuestShare {
  guestId: string;
  displayName: string;
  seatNo: number;
  subtotalMinor: number;
  serviceMinor: number;
  taxMinor: number;
  dueMinor: number;
  paidMinor: number;
  pendingMinor: number;
  outstandingMinor: number;
}

export interface BillLine {
  orderItemId: string;
  dishId: string;
  dishName: string;
  quantity: number;
  unitPriceMinor: number;
  lineMinor: number;
  orderedBy: string;
  claims: { guestId: string; weight: number }[];
}

export interface Payment {
  id: string;
  billId: string;
  guestId: string | null;
  method: PaymentMethod;
  state: PaymentState;
  amountMinor: number;
  tipMinor: number;
  providerReference: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface Bill {
  id: string;
  sessionId: string;
  status: 'OPEN' | 'LOCKED' | 'PAID';
  taxRateBp: number;
  serviceChargeBp: number;
  createdAt: string;
  lockedAt: string | null;
  lines: BillLine[];
  serviceRequests: { id: string; guestId: string; kind: string; name: string; note: string | null; quantity: number; unitPriceMinor: number; lineMinor: number }[];
  totals: BillTotals;
  guests: BillGuestShare[];
  payments: Payment[];
  paidMinor: number;
  pendingMinor: number;
  outstandingMinor: number;
  tipsMinor: number;
}

export interface GuestBill extends Bill {
  mine: BillGuestShare | null;
}
