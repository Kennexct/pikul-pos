import { t } from '../i18n';
import type { AppliedDiscount, Order, OrderItem, Rupiah } from '../types';
import { formatRupiah } from './money';
import { discountAmount, lineGross } from './pricing';

/**
 * Pieces every receipt shows the same way (ADR-035): the screen/print view, the PNG + web copy, the WhatsApp text.
 * A promo item prints "Promo Rp10.000" (the normal price is not printed); an item discount gets its own line.
 */
export const unitPriceText = (item: Pick<OrderItem, 'unitPrice' | 'promoFrom'>): string =>
  item.promoFrom !== undefined && item.promoFrom > item.unitPrice ? t('Promo {0}', formatRupiah(item.unitPrice)) : formatRupiah(item.unitPrice);

/** A saved promo shows as Promo "Grand Opening"; a manual discount keeps its own name ("Diskon 10%", "Gratis"). */
export const discountLabel = (discount: Pick<AppliedDiscount, 'discountId' | 'name'>): string =>
  discount.discountId ? t('Promo "{0}"', discount.name) : discount.name;

/** The item's discount line ("Diskon 10%", 3000), or null. */
export function itemDiscountLine(item: OrderItem): { label: string; amount: Rupiah } | null {
  const amount = discountAmount(lineGross(item), item.discount);
  return item.discount && amount > 0 ? { label: discountLabel(item.discount), amount } : null;
}

/** Discount rows under the subtotal: item discounts together, then the order discount by its name. */
export function discountRows(order: Pick<Order, 'totals' | 'orderDiscount'>): Array<{ label: string; amount: Rupiah }> {
  const rows: Array<{ label: string; amount: Rupiah }> = [];
  if (order.totals.itemDiscountTotal > 0) rows.push({ label: t('Diskon item'), amount: order.totals.itemDiscountTotal });
  if (order.totals.orderDiscountTotal > 0) rows.push({ label: order.orderDiscount ? discountLabel(order.orderDiscount) : t('Diskon'), amount: order.totals.orderDiscountTotal });
  return rows;
}

/** "Anda hemat Rp…": item and order discounts (a promo price is the price, not a discount). 0 = no line. */
export const savedAmount = (order: Pick<Order, 'totals'>): Rupiah => order.totals.itemDiscountTotal + order.totals.orderDiscountTotal;
