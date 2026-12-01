import { useState } from 'react';
import toast from 'react-hot-toast';
import { RupiahInput } from '../../components/ui/RupiahInput';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Sheet } from '../../components/ui/Sheet';
import { Switch } from '../../components/ui/Switch';
import { btnDanger, btnPrimary, inputBase, labelBase } from '../../components/ui/styles';
import { t } from '../../i18n';
import { deleteDiscount, newDiscount, saveDiscount, validateDiscount, DISCOUNT_NAME_MAX } from '../../services/discounts';
import type { Discount, DiscountScope, DiscountType, Id } from '../../types';

interface DiscountFormProps {
  storeId: Id;
  /** null = a new promo. */
  discount: Discount | null;
  onClose: () => void;
}

const SCOPE_OPTIONS = [
  { value: 'item', label: t('Item::satu') },
  { value: 'order', label: t('Total transaksi') },
] as const;
const TYPE_OPTIONS = [
  { value: 'percent', label: t('Persen (%)') },
  { value: 'fixed', label: t('Nominal (Rp)') },
] as const;

/** Add or change a saved promo (ADR-035). */
export function DiscountForm({ storeId, discount, onClose }: DiscountFormProps) {
  const [draft, setDraft] = useState<Discount>(() => discount ?? newDiscount(storeId));
  const [isSaving, setIsSaving] = useState(false);
  const update = (patch: Partial<Discount>) => setDraft((d) => ({ ...d, ...patch }));
  const error = validateDiscount(draft);

  const run = async (action: () => Promise<void>, message: string) => {
    setIsSaving(true);
    try {
      await action();
      toast.success(message);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Gagal menyimpan.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet
      title={discount ? t('Ubah promo') : t('Tambah promo')}
      subtitle={t('Disimpan di toko, muncul di kasir')}
      isOpen
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          {discount && (
            <button type="button" disabled={isSaving} onClick={() => void run(() => deleteDiscount(discount.id), t('Promo dihapus'))} className={btnDanger}>
              {t('Hapus')}
            </button>
          )}
          <button type="button" disabled={isSaving || error !== null} onClick={() => void run(() => saveDiscount(draft), t('Promo disimpan'))} className={`${btnPrimary} flex-1`}>
            {t('Simpan promo')}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <label htmlFor="promo-name" className={labelBase}>{t('Nama promo')}</label>
          <input id="promo-name" value={draft.name} maxLength={DISCOUNT_NAME_MAX} placeholder={t('Contoh: Member, Gratis, Langganan')} onChange={(e) => update({ name: e.target.value })} className={inputBase} />
        </div>
        <div>
          <p className={labelBase}>{t('Berlaku untuk')}</p>
          <SegmentedControl label={t('Berlaku untuk')} isFullWidth options={SCOPE_OPTIONS} value={draft.scope} onChange={(scope: DiscountScope) => update({ scope })} />
        </div>
        <div>
          <p className={labelBase}>{t('Jenis diskon')}</p>
          <SegmentedControl label={t('Jenis diskon')} isFullWidth options={TYPE_OPTIONS} value={draft.type} onChange={(type: DiscountType) => update({ type })} />
        </div>
        <div>
          <label htmlFor="promo-value" className={labelBase}>{draft.type === 'percent' ? t('Besar diskon (%)') : t('Besar diskon')}</label>
          {draft.type === 'percent' ? (
            <input
              id="promo-value"
              inputMode="numeric"
              value={draft.value || ''}
              onChange={(e) => update({ value: Number(e.target.value.replace(/[^\d]/g, '')) || 0 })}
              className={`${inputBase} num`}
            />
          ) : (
            <RupiahInput id="promo-value" value={draft.value || null} onChange={(v) => update({ value: v ?? 0 })} />
          )}
        </div>
        <Switch checked={draft.isActive} onChange={(isActive) => update({ isActive })} label={t('Aktif')} description={t('Matikan untuk menyembunyikan dari kasir.')} />
        {error && draft.name !== '' && <p role="alert" className="text-[13px] text-danger-700">{error}</p>}
      </div>
    </Sheet>
  );
}
