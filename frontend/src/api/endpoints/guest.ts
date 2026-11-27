import type { ClaimSharesInput, CreateCallInput, CreatePaymentInput, PreferencesInput, RecommendationInput, ReviewInput, SubmitOrderInput } from './inputs';
import type { CallRequest, Order, Page } from '../types/common';
import type { GuestBill, GuestSession, Recommendations, ServiceCatalog } from '../types/guest';
import { http } from '../core/http';

const guest = { auth: 'guest' } as const;

export const guestApi = {
  session: () => http.get<GuestSession>('/guest/session', { ...guest }),
  savePreferences: (body: PreferencesInput) => http.put<GuestSession['guest']>('/guest/preferences', { ...guest, body }),
  recommend: (body: RecommendationInput) => http.post<Recommendations>('/guest/recommendations', { ...guest, body, quiet: true }),
  orders: (scope: 'mine' | 'table') => http.get<Page<Order>>('/guest/orders', { ...guest, query: { scope, limit: 50 } }),
  /**
   * `clientUuid` makes a retry safe: the server returns the first order instead of creating a second. Quiet, because the
   * order outbox (`hooks/use-order-outbox.ts`) decides what to tell the guest, including for automatic retries.
   */
  submitOrder: (body: SubmitOrderInput) => http.post<Order>('/guest/orders', { ...guest, body, quiet: true }),
  cancelOrder: (orderId: string) => http.post<Order>(`/guest/orders/${orderId}/cancel`, { ...guest, body: {} }),
  calls: () => http.get<CallRequest[]>('/guest/calls', { ...guest }),
  serviceItems: () => http.get<ServiceCatalog>('/guest/service-items', { ...guest }),
  callStaff: (body: CreateCallInput) => http.post<CallRequest>('/guest/calls', { ...guest, body }),
  bills: () => http.get<{ bills: GuestBill[] }>('/guest/bills', { ...guest }),
  claimShares: (billId: string, body: ClaimSharesInput) => http.put<GuestBill>(`/guest/bills/${billId}/shares`, { ...guest, body }),
  pay: (body: CreatePaymentInput, idempotencyKey: string) =>
    http.post<{ id: string; state: string }>('/guest/payments', { ...guest, body, headers: { 'Idempotency-Key': idempotencyKey } }),
  emailReceipt: (billId: string, email: string) => http.post<never[]>('/guest/receipts', { ...guest, body: { billId, email } }),
  review: (body: ReviewInput) => http.post<never[]>('/guest/reviews', { ...guest, body }),
};
