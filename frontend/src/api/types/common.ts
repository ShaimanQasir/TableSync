import type { ItemState, MemberRole, OrderState } from '@tablesync/contracts';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface RestaurantRef {
  id: string;
  name: string;
  slug: string;
}

export interface Membership {
  role: MemberRole;
  restaurant: RestaurantRef;
}

export interface StaffUser {
  id: string;
  email: string;
  fullName: string;
  memberships: Membership[];
}

export interface Branch {
  id: string;
  restaurantId: string;
  name: string;
  timezone: string;
  taxRateBp: number;
  serviceChargeBp: number;
  autoApproveOrders: boolean;
  selfOpenSessions: boolean;
  wifiSsid: string | null;
  wifiPassword: string | null;
  archivedAt: string | null;
}

export interface ReferenceData {
  allergens: { code: string }[];
  diets: { code: string }[];
  units: { code: string; kind: string }[];
  locales: { code: string; nativeName: string; isRtl: boolean }[];
  currencies: { code: string; minorUnit: number; symbol: string }[];
}

export interface OrderLine {
  id: string;
  dishId: string;
  dishName: string;
  quantity: number;
  unitPriceMinor: number;
  lineMinor: number;
  note: string | null;
  state: ItemState;
  voidReason: string | null;
  omissions: { id: string; name: string }[];
}

export interface Order {
  id: string;
  guestId: string;
  state: OrderState;
  note: string | null;
  submittedAt: string;
  decidedAt: string | null;
  rejectionReason: string | null;
  cancelledAt: string | null;
  items: OrderLine[];
  totalMinor: number;
  allergenWarnings: { dishName: string; allergens: string[] }[];
}

/** An order as the staff inbox shows it: with the guest and table it came from. */
export interface StaffOrder extends Order {
  guest: { displayName: string; seatNo: number; allergens: string[]; diets: string[] };
  tableLabel: string;
}

export interface CallRequest {
  id: string;
  kind: string;
  note: string | null;
  quantity: number;
  unitPriceMinor: number | null;
  itemKey: string | null;
  itemName: string | null;
  quotedUnitPriceMinor: number | null;
  billId: string | null;
  createdAt: string;
  claimedAt: string | null;
  resolvedAt: string | null;
  claimedBy: { id: string; fullName: string } | null;
}

export interface StaffCall extends CallRequest {
  guest: { displayName: string; seatNo: number };
  tableLabel: string;
}
