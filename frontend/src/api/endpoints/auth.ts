import type { StaffUser } from '../types/common';
import { http } from '../core/http';

export interface LoginResult {
  user: StaffUser;
  accessToken: string;
  expiresInSec: number;
}

export const authApi = {
  /** The password never leaves this call; the refresh token comes back as an httpOnly cookie. */
  login: (email: string, password: string) => http.post<LoginResult>('/auth/login', { auth: 'none', body: { email, password } }),
  me: () => http.get<StaffUser>('/auth/me', { auth: 'staff', quiet: true }),
  logout: () => http.post<never[]>('/auth/logout', { auth: 'none', body: {}, quiet: true }),
};
