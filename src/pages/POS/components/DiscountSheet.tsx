import { Lock } from 'lucide-react';
import { useState } from 'react';
import { RupiahInput } from '../../../components/ui/RupiahInput';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Sheet } from '../../../components/ui/Sheet';
import { btnPrimary, btnSecondary, inputBase, labelBase, option, sectionTitle } from '../../../components/ui/styles';
import { PERCENT_MAX } from '../../../constants';
import { formatRupiah } from '../../../lib/money';
import { discountAmount } from '../../../lib/pricing';
import type { AppliedDiscount, Discount, DiscountScope, DiscountType, Id } from '../../../types';
import { t } from '../../../i18n';

interface DiscountSheetProps {
  /** `item`: one cart line (ADR-035); `order`: the whole order (M6). */
  scope: DiscountScope;
  /** The line's name, for an item discount. */
  itemName?: string;
  presets: Discount[];
  current: AppliedDiscount | null;
  /** Ad-hoc percent limit for this user; null = no limit (owner). */
  maxPercent: number | null;
  baseAmount: number;
  /** Asks for the owner PIN; resolves to the approving owner's id, or null when cancelled (ADR-004). */
  onRequestOverride: () => Promise<Id | null>;
  onApply: (discount: AppliedDiscount | null) => void;
  onClose: () => void;
}

const TYPE_OPTIONS = [
  { value: 'percent', label: t('Persen (%)') },
  { value: 'fixed', label: t('Nominal (Rp)') },
] as const;
const QUICK_PERCENTS = [10, 20, 50, 100] as const;

/** Order or item discount: pick a saved promo (no limit, the owner set it up) or enter an ad-hoc % / Rp amount. */
export function DiscountSheet({ scope, itemName, presets, current, maxPercent, baseAmount, onRequestOverride, onApply, onClose }: DiscountSheetProps) {
  const isCustom = current !== null && current.discountId === null;
  const [type, setType] = useState<DiscountType>(isCustom ? current.type : 'percent');
  const [value, setValue] = useState<number | null>(isCustom ? current.value : null);

  const effectivePercent = type === 'percent' ? (value ?? 0) : baseAmount > 0 ? ((value ?? 0) / baseAmount) * PERCENT_MAX : 0;
  const isOverLimit = maxPercent !== null && effectivePercent > maxPercent;
  const isBadValue = value === null || value <= 0 || (type === 'percent' && value > PERCENT_MAX);
  const isInvalid = isBadValue || isOverLimit;
  const isItem = scope === 'item';
  const preview = isBadValue || value === null ? null : discountAmount(baseAmount, { discountId: null, name: '', type, value });

  const applyPreset = (preset: Discount) =>
    onApply({ discountId: preset.id, name: preset.name, type: preset.type, value: preset.value });

  const customName = (v: number) =>
    type === 'percent' ? (v === PERCENT_MAX && isItem ? t('Gratis') : t('Diskon {0}%', v)) : t('Diskon {0}', formatRupiah(v));

  const applyCustom = (approvedById: Id | null = null) => {
    if (isBadValue || value === null) return;
    onApply({ discountId: null, name: customName(value), type, value, approvedById });
  };

  const applyWithOwnerPin = async () => {
    const ownerId = await onRequestOverride();
    if (ownerId) applyCustom(ownerId);
  };

  return (
    <Sheet
      title={isItem ? t('Diskon item') : t('Diskon pesanan')}
      subtitle={isItem && itemName ? `${itemName} · ${formatRupiah(baseAmount)}` : t('Dari {0}', formatRupiah(baseAmount))}
      isOpen
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          {current && (
            <button type="button" onClick={() => onApply(null)} className={btnSecondary}>
              {t('Hapus diskon')}
            </button>
          )}
          <button type="button" disabled={isInvalid} onClick={() => applyCustom()} className={`${btnPrimary} flex-1`}>
            {t('Terapkan')}
          </button>
        </div>
      }
    >
      {presets.length > 0 && (
        <section className="mb-6">
          <h3 className={`${sectionTitle} mb-2.5`}>{t('Promo tersimpan')}</h3>
          <div className="grid grid-cols-2 gap-2">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`${option(current?.discountId === preset.id)} min-h-14 flex-col items-start! gap-0 py-2 text-left`}
              >
                <span className="font-semibold">{preset.name}</span>
                <span className="num text-[13px] opacity-80">{preset.type === 'percent' ? `${preset.value}%` : formatRupiah(preset.value)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className={`${sectionTitle} mb-2.5`}>{t('Diskon manual')}</h3>
        <SegmentedControl label={t('Jenis diskon')} options={TYPE_OPTIONS} value={type} onChange={setType} isFullWidth />
        <div className="mt-3">
          <label htmlFor="discount-value" className={labelBase}>{type === 'percent' ? t('Besar diskon (%)') : t('Besar diskon')}</label>
          {type === 'percent' ? (
            <input
              id="discount-value"
              inputMode="numeric"
              value={value ?? ''}
              onChange={(event) => {
                const parsed = Number(event.target.value.replace(/[^\d]/g, ''));
                setValue(event.target.value === '' ? null : parsed);
              }}
              placeholder="10"
              className={`${inputBase} num`}
            />
          ) : (
            <RupiahInput id="discount-value" value={value} onChange={setValue} />
          )}
        </div>
        {isItem && type === 'percent' && (
          <div className="mt-2 grid grid-cols-4 gap-2">
            {QUICK_PERCENTS.map((p) => (
              <button key={p} type="button" aria-pressed={value === p} onClick={() => setValue(p)} className={`${option(value === p)} num h-11 justify-center!`}>
                {p === PERCENT_MAX ? t('Gratis') : `${p}%`}
              </button>
            ))}
          </div>
        )}
        {preview !== null && (
          <dl className="mt-3 flex flex-col gap-0.5 rounded-lg bg-subtle px-3 py-2.5 text-[14px]">
            <div className="flex justify-between"><dt className="text-muted">{isItem ? t('Harga item') : t('Total sebelum diskon')}</dt><dd className="num">{formatRupiah(baseAmount)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">{t('Diskon')}</dt><dd className="num text-brand-700">−{formatRupiah(preview)}</dd></div>
            <div className="flex justify-between font-semibold"><dt>{t('Jadi')}</dt><dd className="num">{formatRupiah(baseAmount - preview)}</dd></div>
          </dl>
        )}
        {isOverLimit && !isBadValue && (
          <div role="alert" className="mt-3 rounded-lg border border-warn-200 bg-warn-50 p-3">
            <p className="text-[13px] text-warn-700">{t('Melebihi batas diskon kasir (')}{maxPercent}%).</p>
            <button type="button" onClick={() => void applyWithOwnerPin()} className={`${btnSecondary} mt-2 h-11 w-full text-[14px]`}>
              <Lock aria-hidden size={16} /> {t('Setujui dengan PIN pemilik')}
            </button>
          </div>
        )}
      </section>
    </Sheet>
  );
}
