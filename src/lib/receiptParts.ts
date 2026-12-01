import { t } from '../i18n';
import type { AppliedDiscount, Order, OrderItem, Rupiah } from '../types';
import { discountAmount, lineGross } from './pricing';

/**
 * Pieces every receipt shows the same way (ADR-035): the screen/print view, the PNG + web copy, the WhatsApp text.
 * An item prints at its normal price (add-ons included); a promo price and an item discount each get a "-Rp…" line
 * under it, so the customer sees what they saved (Kenny, 2026-12-02).
 */
const isPromo = (item: Pick<OrderItem, 'unitPrice' | 'promoFrom'>): boolean => item.promoFrom !== undefined && item.promoFrom > item.unitPrice;

/** Unit price printed on the item line: the normal price, even when the item was sold at a promo price. */
export const normalUnitPrice = (item: Pick<OrderItem, 'unitPrice' | 'promoFrom'>): Rupiah => (isPromo(item) ? (item.promoFrom ?? item.unitPrice) : item.unitPrice);

/** Line amount at the normal price. */
export const normalLineGross = (item: Pick<OrderItem, 'unitPrice' | 'promoFrom' | 'qty'>): Rupiah => lineGross({ unitPrice: normalUnitPrice(item), qty: item.qty });

/** Saving from a promo price on this line (0 when none). */
export const promoSaving = (item: Pick<OrderItem, 'unitPrice' | 'promoFrom' | 'qty'>): Rupiah => normalLineGross(item) - lineGross(item);

/** A saved promo shows as Promo "Grand Opening"; a manual discount keeps its own name ("Diskon 10%", "Gratis"). */
export const discountLabel = (discount: Pick<AppliedDiscount, 'discountId' | 'name'>): string =>
  discount.discountId ? t('Promo "{0}"', discount.name) : discount.name;

/** Item discount label on the receipt: a saved percent promo also shows its percent (Promo "Member" 10%). */
const itemDiscountLabel = (discount: AppliedDiscount): string =>
  discount.discountId && discount.type === 'percent' ? `${discountLabel(discount)} ${discount.value}%` : discountLabel(discount);

/** The lines under an item: the promo saving ("Promo", -6.000), then the item discount, each only when above 0. */
export function itemDeductions(item: OrderItem): Array<{ label: string; amount: Rupiah }> {
  const rows: Array<{ label: string; amount: Rupiah }> = [];
  const saving = promoSaving(item);
  if (saving > 0) rows.push({ label: t('Promo'), amount: saving });
  const amount = discountAmount(lineGross(item), item.discount);
  if (item.discount && amount > 0) rows.push({ label: itemDiscountLabel(item.discount), amount });
  return rows;
}

/** Discount rows under the subtotal: item discounts together, then the order discount by its name. */
export function discountRows(order: Pick<Order, 'totals' | 'orderDiscount'>): Array<{ label: string; amount: Rupiah }> {
  const rows: Array<{ label: string; amount: Rupiah }> = [];
  if (order.totals.itemDiscountTotal > 0) rows.push({ label: t('Diskon item'), amount: order.totals.itemDiscountTotal });
  if (order.totals.orderDiscountTotal > 0) rows.push({ label: order.orderDiscount ? discountLabel(order.orderDiscount) : t('Diskon'), amount: order.totals.orderDiscountTotal });
  return rows;
}

/** "Anda hemat Rp…": promo prices, item discounts and the order discount. 0 = no line. */
export const savedAmount = (order: Pick<Order, 'totals' | 'items'>): Rupiah =>
  order.items.reduce((sum, item) => sum + promoSaving(item), 0) + order.totals.itemDiscountTotal + order.totals.orderDiscountTotal;
