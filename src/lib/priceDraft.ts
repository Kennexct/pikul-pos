import type { BusinessDate, Product, ProductPromo, Rupiah } from '../types';
import { addDays } from './dateRange';
import { t } from '../i18n';

/**
 * Helpers for the cashier's "Ubah harga" sheet (ADR-036): what changed against the saved product,
 * which field is wrong, and the quick promo periods. Pure, so they are unit tested.
 */

export interface PriceDelta {
  /** New − old, in Rupiah. */
  amount: Rupiah;
  /** Rounded percent of the old price; null when the old price was 0. */
  percent: number | null;
}

/** Difference between the saved price and the typed one, or null when they are the same. */
export function priceDelta(before: Rupiah, after: Rupiah | null | undefined): PriceDelta | null {
  if (after === null || after === undefined || after === before) return null;
  return { amount: after - before, percent: before > 0 ? Math.round(((after - before) / before) * 100) : null };
}

/** Error for a normal price field, or null. */
export const normalPriceError = (price: Rupiah): string | null => (price > 0 ? null : t('Isi harga lebih dari Rp0.'));

/** Error for a promo price field against its normal price, or null. An empty field is not an error here. */
export function promoPriceError(normal: Rupiah, promo: Rupiah | undefined): string | null {
  if (promo === undefined) return null;
  if (promo >= normal) return t('Harus lebih rendah dari harga normal.');
  return null;
}

/**
 * The promo to save: variants whose promo field was left empty are dropped, and a promo with no price at all
 * becomes "no promo". A product without variants keeps an empty promo so the sheet can ask for the price.
 */
export function promoToSave(product: Product): ProductPromo | undefined {
  const promo = product.promo;
  if (!promo) return undefined;
  if (!product.variants?.length) return promo;
  const variantPrices = Object.fromEntries(Object.entries(promo.variantPrices ?? {}).filter(([id]) => product.variants?.some((v) => v.id === id)));
  if (Object.keys(variantPrices).length === 0) return undefined;
  return { ...promo, variantPrices };
}

/** Number of prices that differ between the saved product and the draft (each price and the promo period count once). */
export function countPriceChanges(saved: Product, draft: Product): number {
  let count = 0;
  if (draft.variants?.length) {
    for (const variant of draft.variants) {
      const before = saved.variants?.find((v) => v.id === variant.id);
      if (before?.price !== variant.price) count += 1;
    }
  } else {
    if (saved.basePrice !== draft.basePrice) count += 1;
    const keys = new Set([...Object.keys(saved.modePrices), ...Object.keys(draft.modePrices)]);
    for (const key of keys) if (saved.modePrices[key] !== draft.modePrices[key]) count += 1;
  }
  const before = saved.promo;
  const after = promoToSave(draft);
  if (draft.variants?.length) {
    const ids = new Set([...Object.keys(before?.variantPrices ?? {}), ...Object.keys(after?.variantPrices ?? {})]);
    for (const id of ids) if (before?.variantPrices?.[id] !== after?.variantPrices?.[id]) count += 1;
  } else if (before?.price !== after?.price || (before === undefined) !== (after === undefined)) {
    count += 1;
  }
  if (after && (before?.startsOn !== after.startsOn || before?.endsOn !== after.endsOn)) count += 1;
  return count;
}

export const PROMO_PERIODS = ['open', 'today', 'week', 'month'] as const;
export type PromoPeriod = (typeof PROMO_PERIODS)[number];

/** First and last day for a quick promo period, starting today. "open" clears both dates. */
export function promoPeriodDates(period: PromoPeriod, today: BusinessDate): Pick<ProductPromo, 'startsOn' | 'endsOn'> {
  switch (period) {
    case 'open':
      return {};
    case 'today':
      return { startsOn: today, endsOn: today };
    case 'week':
      return { startsOn: today, endsOn: addDays(today, 6) };
    case 'month': {
      const [y, m] = today.split('-').map(Number);
      const last = new Date(Date.UTC(y ?? 1970, m ?? 1, 0)).getUTCDate();
      return { startsOn: today, endsOn: `${today.slice(0, 7)}-${String(last).padStart(2, '0')}` };
    }
  }
}

/** The quick period that matches the promo's dates today, or null for hand-picked dates. */
export function matchingPromoPeriod(promo: ProductPromo, today: BusinessDate): PromoPeriod | null {
  return (
    PROMO_PERIODS.find((period) => {
      const dates = promoPeriodDates(period, today);
      return dates.startsOn === promo.startsOn && dates.endsOn === promo.endsOn;
    }) ?? null
  );
}
