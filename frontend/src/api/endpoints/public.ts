import type { JoinSessionInput } from './inputs';
import type { ReferenceData } from '../types/common';
import type { GuestJoin, Menu, TableLanding } from '../types/guest';
import { http } from '../core/http';

export const publicApi = {
  reference: () => http.get<ReferenceData>('/reference', { auth: 'none' }),
  table: (qrToken: string) => http.get<TableLanding>(`/public/tables/${qrToken}`, { auth: 'none' }),
  join: (body: JoinSessionInput) => http.post<GuestJoin>('/public/sessions/join', { auth: 'none', body }),
  menu: (slug: string, branchId: string, locale?: string) => http.get<Menu>(`/public/menu/${slug}`, { auth: 'none', query: { branchId, locale } }),
};
