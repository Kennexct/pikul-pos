import type { Id, IsoDateTime } from './index';

/** Local outbox row waiting to be pushed to the server. */
export interface OutboxEntry {
  seq?: number;
  table: SyncTable;
  recordId: Id;
  op: 'upsert';
  queuedAt: IsoDateTime;
  attempts: number;
  lastError?: string;
}

export const SYNC_TABLES = [
  'categories',
  'products',
  'variantGroups',
  'salesModes',
  'paymentMethods',
  'discounts',
  'customers',
  'orders',
  'refunds',
  'auditEvents',
  'storeMembers',
  'expenses',
  'dayClosings',
  'stores',
  'stockItems',
  'stockMoves',
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];
