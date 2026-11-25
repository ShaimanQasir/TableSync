import type { ItemState, MemberRole, TableStatus } from '@tablesync/contracts';
import type { Branch } from './common';

export interface FloorTable {
  id: string;
  floorAreaId: string;
  label: string;
  seats: number;
  posX: number;
  posY: number;
  width: number;
  height: number;
  shape: 'SQUARE' | 'ROUND' | 'RECT';
  status: TableStatus;
  sessionId: string | null;
}

export interface Floor {
  areas: { id: string; name: string; sortOrder: number; tables: FloorTable[] }[];
}

export interface OpenedSession {
  id: string;
  tableId: string;
  tableLabel: string;
  joinCode: string;
  openedAt: string;
}

export interface SessionDetail {
  id: string;
  joinCode: string;
  openedAt: string;
  closedAt: string | null;
  table: { id: string; label: string };
  guests: { id: string; displayName: string; seatNo: number; allergens: string[]; diets: string[] }[];
  bills: { id: string; lockedAt: string | null }[];
}

export interface TableQr {
  tableId: string;
  label: string;
  qrToken: string;
  url: string;
}

export interface KdsTicket {
  id: string;
  orderId: string;
  dishId: string;
  stationId: string;
  dishName: string;
  quantity: number;
  note: string | null;
  orderNote: string | null;
  tableLabel: string;
  guestName: string;
  state: ItemState;
  submittedAt: string;
  startedAt: string | null;
  readyAt: string | null;
  waitingSeconds: number;
  targetSeconds: number;
  overdue: boolean;
  omitted: string[];
  guestAllergens: string[];
  allergyAlert: boolean;
  conflicts: { allergens: string[]; diets: string[] };
}

export interface KdsBoard {
  queued: KdsTicket[];
  cooking: KdsTicket[];
  ready: KdsTicket[];
}

export interface SalesDay {
  day: string;
  branchId: string;
  branchName: string;
  orders: number;
  itemsSold: number;
  grossMinor: number;
}

export interface BestSeller {
  dishId: string;
  dishName: string;
  quantity: number;
  revenueMinor: number;
}

export interface StaffMember {
  userId: string;
  email: string;
  fullName: string;
  role: MemberRole;
  active: boolean;
  joinedAt: string;
}

export interface AdminDish {
  id: string;
  priceMinor: number;
  spiceLevel: number;
  version: number;
  archived: boolean;
  translations: { locale: string; name: string; description: string | null }[];
}

export interface RestaurantDetail {
  id: string;
  slug: string;
  name: string;
  currencyCode: string;
  defaultLocaleCode: string;
  branches: Branch[];
  localeCodes: string[];
}

export interface QrCard extends TableQr {
  area: string;
}

export interface RecipePreview {
  dishId: string;
  name: string;
  station: { id: string; name: string };
  prepMinutes: number | null;
  portions: number;
  ingredients: { ingredientId: string; name: string; quantity: number; unit: string; isRemovable: boolean }[];
  steps: { stepNo: number; instruction: string; durationSeconds: number | null }[];
  allergenChecklist: string[];
}
