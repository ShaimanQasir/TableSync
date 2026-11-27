import type { MemberRole } from '@tablesync/contracts';
import type { BestSeller, RestaurantDetail, SalesDay, StaffMember, TableQr } from '../types/staff';
import type { Branch } from '../types/common';
import { http } from '../core/http';

const staff = { auth: 'staff' } as const;

export const adminApi = {
  restaurant: (restaurantId: string) => http.get<RestaurantDetail>(`/restaurants/${restaurantId}`, { ...staff }),
  /** `selfOpenSessions`: true lets a scan start the visit; false asks guests for the waiter's table code. */
  setSelfOpen: (branchId: string, selfOpenSessions: boolean) => http.patch<Branch>(`/branches/${branchId}`, { ...staff, body: { selfOpenSessions } }),
  members: (restaurantId: string) => http.get<StaffMember[]>(`/restaurants/${restaurantId}/members`, { ...staff }),
  addMember: (restaurantId: string, body: { email: string; fullName: string; password: string; role: MemberRole }) =>
    http.post<StaffMember>(`/restaurants/${restaurantId}/members`, { ...staff, body }),
  changeRole: (restaurantId: string, userId: string, role: MemberRole) =>
    http.patch<StaffMember>(`/restaurants/${restaurantId}/members/${userId}`, { ...staff, body: { role } }),
  removeMember: (restaurantId: string, userId: string) => http.delete<never[]>(`/restaurants/${restaurantId}/members/${userId}`, { ...staff }),
  qrCards: (branchId: string) => http.get<TableQr[]>(`/branches/${branchId}/qr-cards`, { ...staff }),
  sales: (restaurantId: string, from: string, to: string) => http.get<SalesDay[]>(`/restaurants/${restaurantId}/reports/sales`, { ...staff, query: { from, to } }),
  bestSellers: (restaurantId: string, from: string, to: string) =>
    http.get<BestSeller[]>(`/restaurants/${restaurantId}/reports/best-sellers`, { ...staff, query: { from, to, limit: 5 } }),
};
