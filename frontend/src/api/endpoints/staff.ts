import type { Order, Page, StaffCall, StaffOrder } from '../types/common';
import type { Bill } from '../types/guest';
import type { CreatedTable, Floor, FloorArea, KdsBoard, OpenedSession, RecipePreview, SavedTable, SessionDetail, TableQr } from '../types/staff';
import type { AreaInput, CreateTableInput, UpdateTableInput } from './inputs';
import { http } from '../core/http';

const staff = { auth: 'staff' } as const;

export const floorApi = {
  floor: (branchId: string) => http.get<Floor>(`/branches/${branchId}/floor`, { ...staff }),
  openTable: (tableId: string) => http.post<OpenedSession>(`/tables/${tableId}/sessions`, { ...staff, body: {} }),
  session: (sessionId: string) => http.get<SessionDetail>(`/sessions/${sessionId}`, { ...staff }),
  closeSession: (sessionId: string) => http.post<never[]>(`/sessions/${sessionId}/close`, { ...staff, body: {} }),

  createArea: (branchId: string, body: AreaInput) => http.post<FloorArea>(`/branches/${branchId}/areas`, { ...staff, body }),
  renameArea: (areaId: string, name: string) => http.patch<FloorArea>(`/areas/${areaId}`, { ...staff, body: { name } }),
  removeArea: (areaId: string) => http.delete<never[]>(`/areas/${areaId}`, { ...staff }),
  createTable: (areaId: string, body: CreateTableInput) => http.post<CreatedTable>(`/areas/${areaId}/tables`, { ...staff, body }),
  updateTable: (tableId: string, body: UpdateTableInput) => http.patch<SavedTable>(`/tables/${tableId}`, { ...staff, body }),
  removeTable: (tableId: string) => http.delete<never[]>(`/tables/${tableId}`, { ...staff }),
  tableQr: (tableId: string) => http.get<TableQr>(`/tables/${tableId}/qr`, { ...staff }),
  /** Replaces the code: every printed copy of the old one stops working. */
  replaceQr: (tableId: string) => http.post<TableQr>(`/tables/${tableId}/qr/rotate`, { ...staff, body: {} }),
};

export const ordersApi = {
  inbox: (branchId: string, state: 'pending' | 'all') => http.get<Page<StaffOrder>>(`/branches/${branchId}/orders`, { ...staff, query: { state, limit: 50 } }),
  approve: (orderId: string) => http.post<Order>(`/orders/${orderId}/approve`, { ...staff, body: {} }),
  reject: (orderId: string, reason: string) => http.post<Order>(`/orders/${orderId}/reject`, { ...staff, body: { reason } }),
  served: (itemId: string) => http.post<unknown>(`/order-items/${itemId}/served`, { ...staff, body: {} }),
};

export const kitchenApi = {
  board: (branchId: string) => http.get<KdsBoard>(`/branches/${branchId}/kds`, { ...staff }),
  start: (itemId: string) => http.post<unknown>(`/order-items/${itemId}/start`, { ...staff, body: {} }),
  ready: (itemId: string) => http.post<unknown>(`/order-items/${itemId}/ready`, { ...staff, body: {} }),
  recipe: (dishId: string, quantity: number) => http.get<RecipePreview>(`/dishes/${dishId}/preview`, { ...staff, query: { view: 'cook', quantity } }),
  stockouts: (branchId: string) => http.get<{ dishId: string }[]>(`/branches/${branchId}/stockouts`, { ...staff }),
  markSoldOut: (branchId: string, dishId: string) => http.put<never[]>(`/branches/${branchId}/stockouts/${dishId}`, { ...staff }),
  restock: (branchId: string, dishId: string) => http.delete<never[]>(`/branches/${branchId}/stockouts/${dishId}`, { ...staff }),
};

export const callsApi = {
  inbox: (branchId: string, state: 'open' | 'all', cursor?: string) => http.get<Page<StaffCall>>(`/branches/${branchId}/calls`, { ...staff, query: { state, limit: 100, cursor } }),
  claim: (callId: string) => http.post<unknown>(`/calls/${callId}/claim`, { ...staff, body: {} }),
  resolve: ({ callId, unitPriceMinor }: { callId: string; unitPriceMinor?: number }) => http.post<unknown>(`/calls/${callId}/resolve`, { ...staff, body: { unitPriceMinor } }),
};

export const billingApi = {
  open: (sessionId: string) => http.post<Bill>(`/sessions/${sessionId}/bills`, { ...staff, body: {} }),
  get: (billId: string) => http.get<Bill>(`/bills/${billId}`, { ...staff }),
  lock: (billId: string) => http.post<Bill>(`/bills/${billId}/lock`, { ...staff, body: {} }),
  confirmPayment: (paymentId: string) => http.post<unknown>(`/payments/${paymentId}/confirm`, { ...staff, body: {} }),
  failPayment: (paymentId: string, reason: string) => http.post<unknown>(`/payments/${paymentId}/fail`, { ...staff, body: { reason } }),
};
