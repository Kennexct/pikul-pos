import { describe, expect, it } from 'vitest';
import type { Order, OrderItem, Store } from '../types';
import { calculateTotals } from './pricing';
import { buildReceiptDoc } from './receiptDoc';
import { discountLabel, discountRows, itemDiscountLine, savedAmount, unitPriceText } from './receiptParts';
import { buildReceiptText } from './receiptText';

const tax = { taxPct: 0, servicePct: 0, isTaxInclusive: false };
const item = (patch: Partial<OrderItem>): OrderItem => ({ id: 'i', productId: 'p', nameSnapshot: 'Mie Ayam', unitPrice: 10_000, qty: 2, options: [], discount: null, note: '', ...patch });
const items = [
  item({ id: 'a', promoFrom: 13_000 }),
  item({ id: 'b', nameSnapshot: 'Bakso Urat', unitPrice: 15_000, discount: { discountId: null, name: 'Diskon 10%', type: 'percent', value: 10 } }),
  item({ id: 'c', nameSnapshot: 'Es Teh', unitPrice: 5_000, qty: 1, discount: { discountId: null, name: 'Gratis', type: 'percent', value: 100 } }),
];
const orderDiscount = { discountId: 'd', name: 'Langganan 5%', type: 'percent', value: 5 } as const;
const totals = calculateTotals(items, orderDiscount, tax);
const order = {
  id: 'o', storeId: 's', createdAt: '', updatedAt: '', receiptNo: 'INV-1', status: 'paid', salesModeId: 'm', salesModeNameSnapshot: 'Dine In', customerId: null, label: '',
  items, orderDiscount, payments: [], totals, cashierId: 'k', businessDate: '2026-12-01', openedAt: '2026-12-01T05:00:00.000Z', paidAt: '2026-12-01T05:00:00.000Z',
} as Order;
const store = { name: 'Warung', address: '', phone: '', receiptHeader: '', receiptFooter: '', servicePct: 0, taxPct: 0, isTaxInclusive: false, timezone: 'Asia/Jakarta' } as unknown as Store;
const rp = (n: string) => new RegExp(`Rp\\s?${n.replace('.', '\\.')}`);

describe('receipt parts (ADR-035)', () => {
  it('works out totals with item discounts before the order discount', () => {
    expect(totals).toMatchObject({ subtotal: 55_000, itemDiscountTotal: 8_000, orderDiscountTotal: 2_350, grandTotal: 44_650 });
  });
  it('prints a promo item as "Promo Rp…" without the normal price', () => {
    expect(unitPriceText(items[0] as OrderItem)).toMatch(/^Promo Rp\s?10\.000$/);
    expect(unitPriceText(items[1] as OrderItem)).toMatch(/^Rp\s?15\.000$/);
  });
  it('gives each discounted item its own line and splits the totals', () => {
    expect(itemDiscountLine(items[1] as OrderItem)).toEqual({ label: 'Diskon 10%', amount: 3_000 });
    expect(itemDiscountLine(items[0] as OrderItem)).toBeNull();
    expect(discountLabel({ discountId: 'm', name: 'Grand Opening' })).toBe('Promo "Grand Opening"');
    expect(discountRows(order)).toEqual([{ label: 'Diskon item', amount: 8_000 }, { label: 'Promo "Langganan 5%"', amount: 2_350 }]);
    expect(savedAmount(order)).toBe(10_350);
  });
  it('shows the same on the shared receipt and the WhatsApp text', () => {
    const doc = buildReceiptDoc(order, store, 'Rina');
    expect(doc.lines.some((l) => l.k === 'sub' && /^2 × Promo Rp\s?10\.000$/.test(l.l))).toBe(true);
    expect(doc.lines.some((l) => l.k === 'sub' && l.l === 'Gratis' && rp('5.000').test(l.r ?? ''))).toBe(true);
    expect(doc.lines.some((l) => l.l === 'Diskon item' && rp('8.000').test(l.r ?? ''))).toBe(true);
    expect(doc.lines.some((l) => rp('10.350').test(l.l) && /hemat/.test(l.l))).toBe(true);
    expect(JSON.stringify(doc)).not.toMatch(/13\.000/);
    const text = buildReceiptText(order, store);
    expect(text).toMatch(/Promo Rp\s?10\.000/);
    expect(text).toMatch(/Promo "Langganan 5%"\s+-Rp\s?2\.350/);
    expect(text).toMatch(/Anda hemat Rp\s?10\.350/);
  });
});
