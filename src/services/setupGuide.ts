import { LAST_BACKUP_KEY } from '../constants';
import { ONBOARDED_AT_KEY } from './bootstrap';
import { localDb } from '../db/localDb';
import type { GuideFacts, GuideMemory } from '../lib/setupGuide';
import type { OwnerAccess } from '../lib/permissions';
import type { Id, Order, Store } from '../types';
import { voidOrder } from './refunds';
import { t } from '../i18n';

/** Per store, on this device only (ADR-032). */
export const guideKey = (storeId: Id) => `setupGuide:${storeId}`;
/** The "Langkah awal" banner before ADR-032: whoever hid it has closed the guide too. */
const OLD_DISMISSED_KEY = 'checklistDismissed';

const SALE_STATUSES: ReadonlySet<Order['status']> = new Set(['paid', 'partial_refund', 'refunded', 'void']);

export async function readGuideMemory(storeId: Id): Promise<GuideMemory> {
  const raw = (await localDb.meta.get(guideKey(storeId)))?.value;
  let memory: GuideMemory = {};
  try {
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    if (parsed && typeof parsed === 'object') {
      const p = parsed as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
      memory = { welcomedAt: str(p.welcomedAt), closedAt: str(p.closedAt), celebratedAt: str(p.celebratedAt) };
    }
  } catch {
    memory = {};
  }
  if (!memory.closedAt) {
    const old = (await localDb.meta.get(OLD_DISMISSED_KEY))?.value;
    if (old) memory.closedAt = old;
  }
  return memory;
}

/** Merges `patch` into what the device remembers; `null` clears a field (reopening the guide). */
export async function updateGuideMemory(storeId: Id, patch: { [K in keyof GuideMemory]?: string | null }): Promise<void> {
  await localDb.transaction('rw', localDb.meta, async () => {
    const current = await readGuideMemory(storeId);
    const next: Record<string, string> = {};
    for (const key of ['welcomedAt', 'closedAt', 'celebratedAt'] as const) {
      const value = key in patch ? patch[key] : current[key];
      if (value) next[key] = value;
    }
    await localDb.meta.put({ key: guideKey(storeId), value: JSON.stringify(next) });
    if (patch.closedAt === null) await localDb.meta.delete(OLD_DISMISSED_KEY);
  });
}

/** Everything the guide ticks, read from Dexie only (works offline, never on the sell path). */
export async function loadGuideFacts(storeId: Id): Promise<GuideFacts> {
  const products = await localDb.products.where('storeId').equals(storeId).filter((p) => !p.deletedAt).count();
  const methods = await localDb.paymentMethods.where('storeId').equals(storeId).filter((m) => !m.deletedAt && m.isActive).toArray();
  const qris = methods.filter((m) => m.type === 'qris');
  const members = await localDb.storeMembers.where('storeId').equals(storeId).filter((m) => !m.deletedAt).toArray();
  const owner = members.find((m) => m.role === 'owner');
  const openings = await localDb.meta.where('key').startsWith(`openingCash:${storeId}:`).count();
  const sale = await localDb.orders.where('storeId').equals(storeId).filter((o) => SALE_STATUSES.has(o.status)).first();
  return {
    productCount: products,
    usesQris: qris.length > 0,
    hasQrisImage: qris.some((m) => Boolean(m.qrisImageUrl)),
    hasOpenedRegister: openings > 0,
    hasSale: sale !== undefined,
    hasOwnerPin: (owner?.pinHash ?? '') !== '',
    hasStaff: members.some((m) => m.role !== 'owner'),
    hasBackup: (await localDb.meta.get(LAST_BACKUP_KEY)) !== undefined,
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
