/** Realtime contract: event names and the room naming scheme used by Socket.IO. */
export const SOCKET_NAMESPACE = '/realtime';

export const SOCKET_EVENTS = {
  /** Sent once to a socket after it authenticates, listing the rooms it was placed in. */
  CONNECTED: 'realtime.connected',
  ORDER_SUBMITTED: 'order.submitted',
  ORDER_DECIDED: 'order.decided',
  ITEM_STATE_CHANGED: 'item.state_changed',
  KDS_ITEM_ADDED: 'kds.item_added',
  KDS_ITEM_STATE_CHANGED: 'kds.item_state_changed',
  CALL_CREATED: 'call.created',
  CALL_UPDATED: 'call.updated',
  TABLE_STATUS_CHANGED: 'table.status_changed',
  MENU_UPDATED: 'menu.updated',
  STOCKOUT_CHANGED: 'menu.stockout_changed',
  BILL_UPDATED: 'bill.updated',
  PAYMENT_UPDATED: 'payment.updated',
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

export const rooms = {
  branchFloor: (branchId: string) => `branch:${branchId}:floor`,
  branchStation: (branchId: string, stationId: string) => `branch:${branchId}:station:${stationId}`,
  branchMenu: (branchId: string) => `branch:${branchId}:menu`,
  session: (sessionId: string) => `session:${sessionId}`,
} as const;
