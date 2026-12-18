import { localDb } from '../db/localDb';
import { getBusinessDate } from '../lib/businessDate';
import { nowIso, uuidv7 } from '../lib/id';
import { APPROVAL_EXPIRED, approverOf, OWNER_PIN_REQUIRED, requiresOwnerPin, type OwnerAccess } from '../lib/permissions';
import { applyMove, EMPTY_STATE, moveValue, recipeOf, roundQty, saleNeeds, unitCostOf } from '../lib/stock';
import type { Id, Order, OrderItem, PermissionLevel, Product, RefundItem, StockLevel, StockMove, StockMoveKind, Store } from '../types';
import { t } from '../i18n';
import { getDeviceId } from './device';
import { levelsMap } from './stockLevels';

/** Stock writes (ADR-041). Moves are append-only; levels are updated in the same transaction as each move. */

export interface StockContext {
  store: Store;
  actorId: Id;
  access: OwnerAccess;
  now?: Date;
}

export const stockPermissionLevel = (store: Store): PermissionLevel => store.settings.stockPermission ?? 'owner_only';
export const canChangeStock = (store: Store, access: OwnerAccess, now = new Date()) => !requiresOwnerPin(stockPermissionLevel(store), access, now.getTime());

function assertMayChange(ctx: StockContext): void {
  if (!canChangeStock(ctx.store, ctx.access, ctx.now)) throw new Error(ctx.access.kind === 'approved' ? APPROVAL_EXPIRED : OWNER_PIN_REQUIRED);
}

type MoveInput = Pick<StockMove, 'stockItemId' | 'qty' | 'kind' | 'unitCost' | 'refId' | 'reason' | 'note' | 'businessDate' | 'actorId'>;

async function buildMoves(storeId: Id, inputs: readonly MoveInput[]): Promise<StockMove[]> {
  const deviceId = await getDeviceId();
  const now = nowIso();
  return inputs
    .filter((m) => m.qty !== 0)
    .map((m) => ({ ...m, id: uuidv7(), storeId, createdAt: now, updatedAt: now, deviceId, value: moveValue(m.qty, m.unitCost ?? 0) }));
}

/** Writes moves + outbox rows and moves the cached levels on. Call inside a transaction holding these tables. */
async function putMoves(moves: readonly StockMove[]): Promise<void> {
  const queuedAt = nowIso();
  for (const m of moves) {
    await localDb.stockMoves.put(m);
    await localDb.outbox.add({ table: 'stockMoves', recordId: m.id, op: 'upsert', queuedAt, attempts: 0 });
    const prev: StockLevel = (await localDb.stockLevels.get(m.stockItemId)) ?? { stockItemId: m.stockItemId, storeId: m.storeId, ...EMPTY_STATE };
    await localDb.stockLevels.put({ ...prev, ...applyMove(prev, m) });
  }
}

export const STOCK_TABLES = () => [localDb.stockMoves, localDb.stockLevels, localDb.outbox];

/** Products and add-on groups of the order's items, for recipes. */
async function catalogFor(items: readonly OrderItem[]) {
  const ids = [...new Set(items.map((i) => i.productId))];
  const products = (await localDb.products.bulkGet(ids)).filter((p): p is Product => Boolean(p));
  const groups = await localDb.variantGroups.toArray();
  return { products: new Map(products.map((p) => [p.id, p])), groups };
}

/** HPP from recipes at this moment (ADR-041) and the sale moves. Nothing is written yet. */
export async function prepareSale(order: Order): Promise<{ order: Order; moves: StockMove[] }> {
  const { products, groups } = await catalogFor(order.items);
  const levels = await levelsMap(order.storeId);
  const items = order.items.map((item) => {
    const product = products.get(item.productId);
    const lines = product ? recipeOf(product, item.variantId, item.options.map((o) => o.optionId), groups) : [];
    if (lines.length === 0) return item;
    const unitCost = unitCostOf(lines, levels, item.unitCost);
    const { unitCost: _old, ...rest } = item;
    return unitCost === undefined ? rest : { ...rest, unitCost };
  });
  const taken = saleNeeds(order.items, products, groups);
  const moves = await buildMoves(
    order.storeId,
    [...taken].map(([stockItemId, qty]) => ({ stockItemId, qty: -qty, kind: 'sale', unitCost: levels.get(stockItemId)?.avgCost ?? 0, refId: order.id, note: order.receiptNo, businessDate: order.businessDate, actorId: order.cashierId })),
  );
  return { order: { ...order, items }, moves };
}

/** Saves a paid order and its stock moves in ONE transaction: a sale can never be saved without its stock. */
export async function commitSale(order: Order): Promise<Order> {
  const prepared = await prepareSale(order);
  await localDb.transaction('rw', [localDb.orders, ...STOCK_TABLES()], async () => {
    await localDb.orders.put(prepared.order);
    await localDb.outbox.add({ table: 'orders', recordId: prepared.order.id, op: 'upsert', queuedAt: nowIso(), attempts: 0 });
    await putMoves(prepared.moves);
  });
  return prepared.order;
}

/** Moves that put stock back for a void (everything) or a refund that returns items to stock. Cost = the sale's. */
export async function returnMoves(order: Order, kind: Extract<StockMoveKind, 'void' | 'refund'>, refunded: readonly RefundItem[] | 'all', actorId: Id, businessDate: string, refId: Id): Promise<StockMove[]> {
  const sold = (await localDb.stockMoves.where('refId').equals(order.id).toArray()).filter((m) => m.kind === 'sale');
  if (sold.length === 0) return [];
  const costOf = new Map(sold.map((m) => [m.stockItemId, m.unitCost ?? 0]));
  let back: Map<Id, number>;
  if (refunded === 'all') {
    back = new Map(sold.map((m) => [m.stockItemId, -m.qty]));
  } else {
    const { products, groups } = await catalogFor(order.items);
    const items = refunded.flatMap((r) => {
      const item = order.items.find((i) => i.id === r.orderItemId);
      return item ? [{ ...item, qty: r.qty }] : [];
    });
    back = saleNeeds(items, products, groups);
  }
  return buildMoves(
    order.storeId,
    [...back].map(([stockItemId, qty]) => ({ stockItemId, qty: roundQty(qty), kind, unitCost: costOf.get(stockItemId) ?? 0, refId, note: order.receiptNo, businessDate, actorId })),
  );
}

export const putReturnMoves = putMoves;

/** "Kembalikan ke stok" default: on when every refunded item is a product that counts itself. */
export async function defaultRestock(order: Order): Promise<boolean> {
  const { products, groups } = await catalogFor(order.items);
  const counted = new Set((await localDb.stockItems.where('storeId').equals(order.storeId).toArray()).filter((i) => i.kind === 'product').map((i) => i.id));
  const lines = order.items.flatMap((item) => {
    const p = products.get(item.productId);
    return p ? recipeOf(p, item.variantId, item.options.map((o) => o.optionId), groups) : [];
  });
  return lines.length > 0 && lines.every((l) => counted.has(l.stockItemId));
}

export interface StockInInput {
  stockItemId: Id;
  /** Base units, positive. */
  qty: number;
  /** Total paid, whole Rupiah. Absent = keep the average cost. */
  totalCost?: number;
  note: string;
}

/** "Stok masuk" (and the starting stock of a new item). Staff need the owner PIN unless the rule allows them. */
export async function stockIn(input: StockInInput, ctx: StockContext, kind: Extract<StockMoveKind, 'in' | 'initial'> = 'in'): Promise<void> {
  assertMayChange(ctx);
  if (!Number.isFinite(input.qty) || input.qty <= 0) throw new Error(t('Jumlah harus lebih dari 0.'));
  if (input.totalCost !== undefined && (!Number.isSafeInteger(input.totalCost) || input.totalCost < 0)) throw new Error(t('Harga tidak valid.'));
  const level = await localDb.stockLevels.get(input.stockItemId);
  const unitCost = input.totalCost !== undefined ? input.totalCost / input.qty : level?.avgCost;
  const businessDate = getBusinessDate(ctx.now ?? new Date(), ctx.store);
  const moves = await buildMoves(ctx.store.id, [{ stockItemId: input.stockItemId, qty: roundQty(input.qty), kind, unitCost, note: input.note.trim(), businessDate, actorId: ctx.actorId }]);
  await localDb.transaction('rw', STOCK_TABLES(), () => putMoves(moves));
}

export interface OpnameRow {
  stockItemId: Id;
  /** What was counted, base units. */
  counted: number;
}

/** Stock opname: one move per changed item for the difference, plus one audit event. Returns how many items changed. */
export async function saveOpname(rows: readonly OpnameRow[], reason: string, note: string, ctx: StockContext): Promise<number> {
  assertMayChange(ctx);
  if (rows.some((r) => !Number.isFinite(r.counted) || r.counted < 0)) throw new Error(t('Jumlah hitungan tidak valid.'));
  const levels = await levelsMap(ctx.store.id);
  const refId = uuidv7();
  const businessDate = getBusinessDate(ctx.now ?? new Date(), ctx.store);
  const inputs: MoveInput[] = rows.flatMap((r) => {
    const lv = levels.get(r.stockItemId);
    const diff = roundQty(r.counted - (lv?.onHand ?? 0));
    return diff === 0 ? [] : [{ stockItemId: r.stockItemId, qty: diff, kind: 'opname' as const, unitCost: lv?.avgCost ?? 0, refId, reason, note: note.trim(), businessDate, actorId: ctx.actorId }];
  });
  const moves = await buildMoves(ctx.store.id, inputs);
  if (moves.length === 0) return 0;
  const now = nowIso();
  await localDb.transaction('rw', [...STOCK_TABLES(), localDb.auditEvents], async () => {
    await putMoves(moves);
    const audit = {
      id: uuidv7(),
      storeId: ctx.store.id,
      createdAt: now,
      updatedAt: now,
      entity: 'stock',
      entityId: refId,
      action: 'opname',
      actorId: ctx.actorId,
      payload: { reason, note: note.trim(), items: moves.map((m) => ({ stockItemId: m.stockItemId, qty: m.qty, value: m.value })), approvedById: approverOf(ctx.access) },
    };
    await localDb.auditEvents.put(audit);
    await localDb.outbox.add({ table: 'auditEvents', recordId: audit.id, op: 'upsert', queuedAt: now, attempts: 0 });
  });
  return moves.length;
}
