import { localDb } from '../db/localDb';
import { nowIso, uuidv7 } from '../lib/id';
import { baseUnitOf, countedUnit, roundQty } from '../lib/stock';
import type { Id, Product, RecipeLine, StockDisplayUnit, StockItem } from '../types';
import { t } from '../i18n';
import { saveAndQueue } from './sync';

/** Stock item definitions (ADR-041). Never deleted: archiving keeps the history readable. */

export interface StockItemDraft {
  id?: Id;
  name: string;
  displayUnit: StockDisplayUnit;
  /** Base units. */
  minQty: number;
}

export async function saveStockItem(storeId: Id, draft: StockItemDraft): Promise<StockItem> {
  const name = draft.name.trim();
  if (!name) throw new Error(t('Nama bahan wajib diisi.'));
  const now = nowIso();
  const existing = draft.id ? await localDb.stockItems.get(draft.id) : undefined;
  const same = (await localDb.stockItems.where('storeId').equals(storeId).toArray()).find((i) => i.isActive && i.id !== draft.id && i.name.toLowerCase() === name.toLowerCase());
  if (same) throw new Error(t('Sudah ada bahan bernama {0}.', same.name));
  // The base unit never changes once set (moves are counted in it); only g ↔ kg or ml ↔ l display switches.
  const unit = existing?.unit ?? baseUnitOf(draft.displayUnit);
  const displayUnit = baseUnitOf(draft.displayUnit) === unit ? draft.displayUnit : (existing?.displayUnit ?? draft.displayUnit);
  const item: StockItem = {
    id: existing?.id ?? uuidv7(),
    storeId,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    name,
    kind: existing?.kind ?? 'ingredient',
    unit,
    displayUnit,
    minQty: Math.max(0, roundQty(draft.minQty)),
    isActive: true,
    ...(existing?.productId ? { productId: existing.productId } : {}),
    ...(existing?.variantId ? { variantId: existing.variantId } : {}),
  };
  await saveAndQueue('stockItems', item);
  return item;
}

export async function setStockItemActive(id: Id, isActive: boolean): Promise<void> {
  const item = await localDb.stockItems.get(id);
  if (!item) throw new Error(t('Bahan tidak ditemukan.'));
  await saveAndQueue('stockItems', { ...item, isActive, updatedAt: nowIso() });
}

/** Names of menu items (and add-ons) whose recipe uses this stock item. */
export async function usedBy(storeId: Id, itemId: Id): Promise<string[]> {
  const uses = (lines: RecipeLine[] | undefined) => Boolean(lines?.some((l) => l.stockItemId === itemId));
  const products = (await localDb.products.where('storeId').equals(storeId).toArray()).filter((p) => !p.deletedAt);
  const groups = (await localDb.variantGroups.where('storeId').equals(storeId).toArray()).filter((g) => !g.deletedAt);
  const names = [
    ...products.filter((p) => uses(p.recipe)).map((p) => p.name),
    ...products.flatMap((p) => (p.variants ?? []).filter((v) => uses(v.recipe)).map((v) => `${p.name} – ${v.name}`)),
    ...groups.flatMap((g) => g.options.filter((o) => uses(o.recipe)).map((o) => `${g.name}: ${o.name}`)),
  ];
  return [...new Set(names)];
}

/**
 * "Hitung produk ini": a product (or each of its variants) gets its own stock item and a recipe of itself × the sale unit.
 * Returns the product with recipes set; the caller saves it. Existing counted items are reused.
 */
export async function withCountedStock(product: Product, minQty = 0): Promise<{ product: Product; items: StockItem[] }> {
  const unit = countedUnit(product.unit);
  if (!unit) throw new Error(t('Produk per meter belum bisa dihitung stoknya.'));
  const now = nowIso();
  const mine = (await localDb.stockItems.where('storeId').equals(product.storeId).toArray()).filter((i) => i.kind === 'product' && i.productId === product.id);
  const items: StockItem[] = [];
  const itemFor = (variantId: Id | undefined, name: string): StockItem => {
    const found = mine.find((i) => i.variantId === variantId);
    const item: StockItem = found
      ? { ...found, name, isActive: true, updatedAt: now }
      : { id: uuidv7(), storeId: product.storeId, createdAt: now, updatedAt: now, name, kind: 'product', unit: baseUnitOf(unit.unit), displayUnit: unit.unit, minQty, productId: product.id, isActive: true, ...(variantId ? { variantId } : {}) };
    items.push(item);
    return item;
  };
  const line = (item: StockItem): RecipeLine[] => [{ stockItemId: item.id, qty: unit.perSale }];
  if (product.variants?.length) {
    const variants = product.variants.map((v) => ({ ...v, recipe: line(itemFor(v.id, `${product.name} – ${v.name}`)) }));
    const { recipe: _r, ...rest } = product;
    return { product: { ...rest, variants }, items };
  }
  return { product: { ...product, recipe: line(itemFor(undefined, product.name)) }, items };
}

export async function saveStockItems(items: readonly StockItem[]): Promise<void> {
  for (const item of items) await saveAndQueue('stockItems', item);
}

/** The counted stock item of a product that counts itself, if any (to show its quantity in the form). */
export const isCountedRecipe = (lines: RecipeLine[] | undefined, items: ReadonlyMap<Id, StockItem>) => Boolean(lines?.length === 1 && items.get(lines[0]!.stockItemId)?.kind === 'product');
