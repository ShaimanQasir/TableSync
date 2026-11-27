/** The whole backend surface for the app. UI code imports from here and never calls fetch itself. */
export { configureApi, refreshStaffToken, type ApiHost } from './core/http';
export { ApiError, isApiError } from './core/errors';
export { authApi } from './endpoints/auth';
export { publicApi } from './endpoints/public';
export { guestApi } from './endpoints/guest';
export { floorApi, ordersApi, kitchenApi, callsApi, billingApi } from './endpoints/staff';
export { adminApi } from './endpoints/admin';
export { catalogApi } from './endpoints/catalog';
export type * from './types/common';
export type * from './types/guest';
export type * from './types/staff';
export type * from './types/catalog';
export type * from './endpoints/inputs';
