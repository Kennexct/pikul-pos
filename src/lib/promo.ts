import type { BusinessDate, Product, ProductPromo, ProductVariant, Rupiah, SalesMode } from '../types';
import { resolveModePrice } from './pricing';
import { priceTarget } from './productVariants';
import { t } from '../i18n';

/**
 * Promo prices (ADR-035). A promo is a lower price on a product or variant, optionally limited to business dates.
 * The saving (normal − promo) is taken off every sales mode: markup modes add their markup on the promo price,
 * modes with their own price lose the same Rupiah amount. Checked on the device, so it works offline.
 */

export const isPromoRunning = (promo: ProductPromo | undefined, today: BusinessDate): boolean =>
  promo !== undefined && (!promo.startsOn || promo.startsOn <= today) && (!promo.endsOn || promo.endsOn >= today);

/** Promo price of the product (or of one variant) for the default mode, or null when none is set. Ignores dates. */
export function promoPriceOf(product: Product, variant: ProductVariant | undefined): Rupiah | null {
  const promo = product.promo;
  if (!promo) return null;
  const price = variant ? promo.variantPrices?.[variant.id] : promo.price;
  if (price === undefined) return null;
  const normal = variant ? variant.price : product.basePrice;
  return price < normal ? price : null;
}

/** Promo price running today, or null. */
export function activePromoPrice(product: Product, variant: ProductVariant | undefined, today: BusinessDate): Rupiah | null {
  return isPromoRunning(product.promo, today) ? promoPriceOf(product, variant) : null;
}

export interface SalePrice {
  /** What the customer pays for one unit, before add-ons. */
  price: Rupiah;
  /** Normal price when `price` is a promo price; absent otherwise. */
  promoFrom?: Rupiah;
}

/** Unit price for a sales mode, promo included when it runs today. */
export function salePrice(product: Product, variant: ProductVariant | undefined, mode: SalesMode, today: BusinessDate): SalePrice {
  const target = priceTarget(product, variant);
  const normal = resolveModePrice(target, mode);
  const promo = activePromoPrice(product, variant, today);
  if (promo === null) return { price: normal };
  const saving = target.basePrice - promo;
  const modePrices = Object.fromEntries(Object.entries(target.modePrices).map(([id, p]) => [id, Math.max(0, p - saving)]));
  const price = resolveModePrice({ ...target, basePrice: promo, modePrices }, mode);
  return price < normal ? { price, promoFrom: normal } : { price: normal };
}

/** Lowest sale price over the variants — what a tile shows as "mulai", with the normal lowest price when on promo. */
export function fromSalePrice(product: Product, mode: SalesMode, today: BusinessDate): SalePrice {
  const variants = product.variants ?? [];
  if (variants.length === 0) return salePrice(product, undefined, mode, today);
  const prices = variants.map((v) => salePrice(product, v, mode, today));
  const lowest = Math.min(...prices.map((p) => p.price));
  const lowestNormal = Math.min(...prices.map((p) => p.promoFrom ?? p.price));
  return lowest < lowestNormal ? { price: lowest, promoFrom: lowestNormal } : { price: lowest };
}

/** True when any variant or the product has a promo price running today. */
export const hasRunningPromo = (product: Product, today: BusinessDate): boolean =>
  isPromoRunning(product.promo, today) &&
  ((product.variants?.length ?? 0) > 0 ? (product.variants ?? []).some((v) => promoPriceOf(product, v) !== null) : promoPriceOf(product, undefined) !== null);

/** First problem with a promo, or null. Called when a product is saved. */
export function validatePromo(product: Product): string | null {
  const promo = product.promo;
  if (!promo) return null;
  const variants = product.variants ?? [];
  const pairs: Array<[string, Rupiah | undefined, Rupiah]> =
    variants.length > 0 ? variants.map((v) => [v.name, promo.variantPrices?.[v.id], v.price]) : [[product.name, promo.price, product.basePrice]];
  const set = pairs.filter((pair): pair is [string, Rupiah, Rupiah] => pair[1] !== undefined);
  if (set.length === 0) return t('Isi harga promo.');
  for (const [name, price, normal] of set) {
    if (!Number.isSafeInteger(price) || price < 0) return t('Harga promo "{0}" tidak valid.', name);
    if (price >= normal) return t('Harga promo "{0}" harus lebih rendah dari harga normal.', name);
  }
  if (promo.startsOn && promo.endsOn && promo.endsOn < promo.startsOn) return t('Tanggal selesai promo sebelum tanggal mulai.');
  return null;
}

/** Saving in percent, rounded, for the "Hemat 23%" hint. */
export const savingPercent = (normal: Rupiah, promo: Rupiah): number => (normal > 0 ? Math.round(((normal - promo) / normal) * 100) : 0);

/** Drops promo prices that no longer apply: variant entries of removed variants, the single price of a variant product. */
export function normalizePromo(product: Product): Product {
  const promo = product.promo;
  if (!promo) return product;
  const variants = product.variants ?? [];
  const next: ProductPromo = { ...promo };
  if (variants.length > 0) {
    delete next.price;
    const ids = new Set(variants.map((v) => v.id));
    next.variantPrices = Object.fromEntries(Object.entries(promo.variantPrices ?? {}).filter(([id]) => ids.has(id)));
  } else {
    delete next.variantPrices;
  }
  return { ...product, promo: next };
}
