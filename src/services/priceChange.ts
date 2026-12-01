import { localDb } from '../db/localDb';
import { APPROVAL_EXPIRED, approverOf, OWNER_PIN_REQUIRED, requiresOwnerPin, type OwnerAccess } from '../lib/permissions';
import type { Id, PermissionLevel, Product, ProductPromo, Rupiah, Store } from '../types';
import { writeAudit } from './audit';
import { saveProduct } from './catalog';
import { t } from '../i18n';

/** Prices the "Ubah harga" sheet edits (ADR-036). Everything else about the product stays as it is. */
export interface PriceChange {
  /** Default-mode price; ignored for products with variants. */
  basePrice: Rupiah;
  /** salesModeId -> price for "per product" modes; ignored for products with variants. */
  modePrices: Record<Id, Rupiah>;
  /** variantId -> new prices, for products with variants. */
  variants?: Record<Id, { price: Rupiah; modePrices: Record<Id, Rupiah> }>;
  /** Absent = no promo. */
  promo?: ProductPromo;
}

export interface PriceChangeContext {
  store: Store;
  actorId: Id;
  /** Owner powers now, or a one-time approval from the owner PIN prompt. */
  access: OwnerAccess;
  now?: Date;
}

export const priceChangeLevel = (store: Store): PermissionLevel => store.settings.priceChangePermission ?? 'owner_only';

/** True when this access may change prices without asking for the owner PIN again. */
export function canChangePrices(store: Store, access: OwnerAccess, now = new Date()): boolean {
  return !requiresOwnerPin(priceChangeLevel(store), access, now.getTime());
}

/** The prices of a product as one flat record, for the audit log (old → new). */
function priceSnapshot(product: Product): Record<string, unknown> {
  return {
    basePrice: product.basePrice,
    modePrices: product.modePrices,
    ...(product.variants?.length ? { variants: product.variants.map((v) => ({ id: v.id, name: v.name, price: v.price, modePrices: v.modePrices ?? {} })) } : {}),
    promo: product.promo ?? null,
  };
}

/** Applies a price change from the cashier, checks the permission again, and writes `product / price_change` to the audit log. */
export async function changePrices(productId: Id, change: PriceChange, ctx: PriceChangeContext): Promise<Product> {
  if (!canChangePrices(ctx.store, ctx.access, ctx.now)) {
    throw new Error(ctx.access.kind === 'approved' ? APPROVAL_EXPIRED : OWNER_PIN_REQUIRED);
  }
  const product = await localDb.products.get(productId);
  if (!product || product.deletedAt || product.storeId !== ctx.store.id) throw new Error(t('Produk tidak ditemukan.'));

  const next: Product = { ...product };
  if (product.variants?.length) {
    next.variants = product.variants.map((v) => {
      const patch = change.variants?.[v.id];
      return patch ? { ...v, price: patch.price, modePrices: patch.modePrices } : v;
    });
  } else {
    next.basePrice = change.basePrice;
    next.modePrices = change.modePrices;
  }
  if (change.promo) next.promo = change.promo;
  else delete next.promo;

  const before = priceSnapshot(product);
  await saveProduct(next);
  const saved = (await localDb.products.get(productId)) ?? next;
  const after = priceSnapshot(saved);
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    await writeAudit({
      storeId: ctx.store.id,
      actorId: ctx.actorId,
      entity: 'product',
      entityId: productId,
      action: 'price_change',
      payload: { name: product.name, before, after, approvedById: approverOf(ctx.access) },
    });
  }
  return saved;
}
