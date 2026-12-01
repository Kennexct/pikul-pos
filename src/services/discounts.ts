import { localDb } from '../db/localDb';
import { nowIso } from '../lib/id';
import { PERCENT_MAX } from '../constants';
import type { Discount, Id } from '../types';
import { newMeta } from './catalog';
import { saveAndQueue } from './sync';
import { t } from '../i18n';

/** Saved promos ("Promo tersimpan", ADR-035): ready-made discounts the cashier picks for an item or the whole order. */
export const DISCOUNT_NAME_MAX = 40;

export function validateDiscount(discount: Pick<Discount, 'name' | 'type' | 'value'>): string | null {
  const name = discount.name.trim();
  if (name === '') return t('Nama promo wajib diisi.');
  if (name.length > DISCOUNT_NAME_MAX) return t('Nama promo maksimal {0} karakter.', DISCOUNT_NAME_MAX);
  if (!Number.isSafeInteger(discount.value) || discount.value <= 0) return t('Besar diskon harus lebih dari 0.');
  if (discount.type === 'percent' && discount.value > PERCENT_MAX) return t('Diskon persen maksimal 100%.');
  return null;
}

export const newDiscount = (storeId: Id): Discount => ({ ...newMeta(storeId), name: '', scope: 'item', type: 'percent', value: 10, isActive: true });

export async function saveDiscount(discount: Discount): Promise<void> {
  const error = validateDiscount(discount);
  if (error) throw new Error(error);
  await saveAndQueue('discounts', { ...discount, name: discount.name.trim(), updatedAt: nowIso() });
}

/** Soft delete so other devices drop it on sync; past orders keep their own copy of the discount. */
export async function deleteDiscount(id: Id): Promise<void> {
  const discount = await localDb.discounts.get(id);
  if (!discount) return;
  const now = nowIso();
  await saveAndQueue('discounts', { ...discount, isActive: false, deletedAt: now, updatedAt: now });
}
