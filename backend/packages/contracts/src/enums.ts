/** Closed value sets shared by API, web and mobile. Database enums must mirror these. */
export const MEMBER_ROLES = ['OWNER', 'MANAGER', 'WAITER', 'KITCHEN'] as const;
export const CALL_KINDS = ['WATER', 'ASSISTANCE', 'CUTLERY', 'BILL', 'OTHER'] as const;
export const PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER', 'CARD', 'WALLET'] as const;
export const TABLE_SHAPES = ['SQUARE', 'ROUND', 'RECT'] as const;
export const MOODS = ['COSY', 'LIGHT', 'TREAT', 'QUICK', 'ADVENTUROUS'] as const;
export const ITEM_STATES = ['QUEUED', 'COOKING', 'READY', 'SERVED', 'VOIDED'] as const;
export const ORDER_STATES = ['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export const PAYMENT_STATES = ['PENDING', 'CONFIRMED', 'FAILED'] as const;
export const TABLE_STATUSES = [
  'FREE', 'SEATED', 'ORDERED', 'FOOD_READY', 'NEEDS_HELP', 'BILL_REQUESTED', 'PAYING',
] as const;

export type MemberRole = (typeof MEMBER_ROLES)[number];
export type CallKind = (typeof CALL_KINDS)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type Mood = (typeof MOODS)[number];
export type ItemState = (typeof ITEM_STATES)[number];
export type OrderState = (typeof ORDER_STATES)[number];
export type PaymentState = (typeof PAYMENT_STATES)[number];
export type TableStatus = (typeof TABLE_STATUSES)[number];
export type TableShape = (typeof TABLE_SHAPES)[number];
