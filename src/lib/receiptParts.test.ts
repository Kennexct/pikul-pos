import { describe, expect, it } from 'vitest';
import type { Order, OrderItem, Store } from '../types';
import { calculateTotals } from './pricing';
import { buildReceiptDoc } from './receiptDoc';
import { discountLabel, discountRows, itemDeductions, normalLineGross, savedAmount } from './receiptParts';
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
  it('prints a promo item at its normal price with a "Promo" saving line', () => {
    expect(normalLineGross(items[0] as OrderItem)).toBe(26_000);
    expect(itemDeductions(items[0] as OrderItem)).toEqual([{ label: 'Promo', amount: 6_000 }]);
    expect(normalLineGross(items[1] as OrderItem)).toBe(30_000);
  });
  it('labels a saved percent promo with its percent, a manual one by its name', () => {
    const member = item({ discount: { discountId: 'm', name: 'Member', type: 'percent', value: 10 }, promoFrom: 13_000 });
    expect(itemDeductions(member)).toEqual([{ label: 'Promo', amount: 6_000 }, { label: 'Promo "Member" 10%', amount: 2_000 }]);
  });
  it('gives each discounted item its own line and splits the totals', () => {
    expect(itemDeductions(items[1] as OrderItem)).toEqual([{ label: 'Diskon 10%', amount: 3_000 }]);
    expect(discountLabel({ discountId: 'm', name: 'Grand Opening' })).toBe('Promo "Grand Opening"');
    expect(discountRows(order)).toEqual([{ label: 'Diskon item', amount: 8_000 }, { label: 'Promo "Langganan 5%"', amount: 2_350 }]);
    expect(savedAmount(order)).toBe(16_350);
  });
  it('shows the same on the shared receipt and the WhatsApp text', () => {
    const doc = buildReceiptDoc(order, store, 'Rina');
    expect(doc.lines.some((l) => l.k === 'sub' && /^2 × Rp\s?13\.000$/.test(l.l) && rp('26.000').test(l.r ?? ''))).toBe(true);
    expect(doc.lines.some((l) => l.k === 'sub' && l.l === 'Promo' && rp('6.000').test(l.r ?? ''))).toBe(true);
    expect(doc.lines.some((l) => l.k === 'sub' && l.l === 'Gratis' && rp('5.000').test(l.r ?? ''))).toBe(true);
    expect(doc.lines.some((l) => l.l === 'Diskon item' && rp('8.000').test(l.r ?? ''))).toBe(true);
    expect(doc.lines.some((l) => rp('16.350').test(l.l) && /hemat/.test(l.l))).toBe(true);
    const text = buildReceiptText(order, store);
    expect(text).toMatch(/2x Mie Ayam\s+Rp\s?26\.000\n\s+Promo\s+-Rp\s?6\.000/);
    expect(text).toMatch(/Promo "Langganan 5%"\s+-Rp\s?2\.350/);
    expect(text).toMatch(/Anda hemat Rp\s?16\.350/);
  });
});
