import { ONBOARDED_AT_KEY } from './bootstrap';
import { localDb } from '../db/localDb';
import type { GuideFacts, GuideMemory } from '../lib/setupGuide';
import type { OwnerAccess } from '../lib/permissions';
import type { Id, Order, Store } from '../types';
import { voidOrder } from './refunds';
import { nowIso } from '../lib/id';
import { t } from '../i18n';

/** Per store, on this device only (ADR-032). */
export const guideKey = (storeId: Id) => `setupGuide:${storeId}`;

const SALE_STATUSES: ReadonlySet<Order['status']> = new Set(['paid', 'partial_refund', 'refunded', 'void']);

export async function readGuideMemory(storeId: Id): Promise<GuideMemory> {
  const raw = (await localDb.meta.get(guideKey(storeId)))?.value;
  try {
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    if (!parsed || typeof parsed !== 'object') return {};
    const p = parsed as Record<string, unknown>;
    // Before the revision this was the welcome sheet's "welcomedAt": that merchant has met the guide already.
    const startedAt = p.startedAt ?? p.welcomedAt;
    return typeof startedAt === 'string' ? { startedAt } : {};
  } catch {
    return {};
  }
}

/** Remembers that the tutorial has started by itself, so it never does again on this device. */
export async function markTutorialStarted(storeId: Id): Promise<void> {
  await localDb.meta.put({ key: guideKey(storeId), value: JSON.stringify({ startedAt: nowIso() }) });
}

/** What the tutorial needs to know, read from Dexie only (works offline, never on the sell path). */
export async function loadGuideFacts(storeId: Id): Promise<GuideFacts> {
  const products = await localDb.products.where('storeId').equals(storeId).filter((p) => !p.deletedAt).count();
  const methods = await localDb.paymentMethods.where('storeId').equals(storeId).filter((m) => !m.deletedAt && m.isActive).toArray();
  const qris = methods.filter((m) => m.type === 'qris');
  const openings = await localDb.meta.where('key').startsWith(`openingCash:${storeId}:`).count();
  const sale = await localDb.orders.where('storeId').equals(storeId).filter((o) => SALE_STATUSES.has(o.status)).first();
  return {
    productCount: products,
    usesQris: qris.length > 0,
    hasQrisImage: qris.some((m) => Boolean(m.qrisImageUrl)),
    hasOpenedRegister: openings > 0,
    hasSale: sale !== undefined,
    isMadeHere: (await localDb.meta.get(ONBOARDED_AT_KEY)) !== undefined,
  };
}

/** The newest paid sale made since `since` (ISO): the practice sale of the tour. */
export async function findPracticeSale(storeId: Id, since: string): Promise<Order | undefined> {
  const orders = await localDb.orders.where('[storeId+status]').equals([storeId, 'paid']).filter((o) => o.createdAt >= since).toArray();
  return orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

/** Voids the practice sale through the normal void path (linked record + audit, ADR-002); reason "Latihan". */
export async function voidPracticeSale(store: Store, since: string, actorId: Id, access: OwnerAccess): Promise<string> {
  const order = await findPracticeSale(store.id, since);
  if (!order) throw new Error(t('Transaksi latihan tidak ditemukan.'));
  await voidOrder(order.id, { code: 'other', note: t('Latihan') }, { store, actorId, access });
  return order.receiptNo;
}
