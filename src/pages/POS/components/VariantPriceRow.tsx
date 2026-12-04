import { Plus, Tag, X } from 'lucide-react';
import { RupiahInput } from '../../../components/ui/RupiahInput';
import { btnGhost } from '../../../components/ui/styles';
import { t } from '../../../i18n';
import { normalPriceError, promoPriceError } from '../../../lib/priceDraft';
import { savingPercent } from '../../../lib/promo';
import type { ProductVariant, Rupiah } from '../../../types';
import { PriceHint } from './PriceHint';

interface VariantPriceRowProps {
  variant: ProductVariant;
  /** Saved price, for the "Sebelumnya" line. */
  savedPrice: Rupiah;
  /** Promo price typed for this variant; undefined while the field is empty. */
  promo: Rupiah | undefined;
  isPromoOpen: boolean;
  onPrice: (price: number) => void;
  onPromo: (price: number | null) => void;
  onOpenPromo: () => void;
  onRemovePromo: () => void;
}

/** Field column: the same width on every row so the prices line up like a price list. */
const ROW = 'grid grid-cols-[minmax(0,1fr)_minmax(0,11rem)] items-start gap-x-3';

/** One variant in "Ubah harga": name on the left, price on the right, its promo price right under it. */
export function VariantPriceRow({ variant, savedPrice, promo, isPromoOpen, onPrice, onPromo, onOpenPromo, onRemovePromo }: VariantPriceRowProps) {
  const priceId = `edit-variant-${variant.id}`;
  const promoId = `promo-${variant.id}`;
  const priceError = normalPriceError(variant.price);
  const promoError = promoPriceError(variant.price, promo);
  const saving = promo !== undefined && !promoError ? t('Hemat {0}%', savingPercent(variant.price, promo)) : t('Kosongkan = tanpa promo');
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className={ROW}>
        <div className="flex min-h-12 flex-col justify-center">
          <label htmlFor={priceId} className="text-body font-medium text-ink">{variant.name}</label>
        </div>
        <div>
          <RupiahInput id={priceId} value={variant.price || null} onChange={(v) => onPrice(v ?? 0)} isInvalid={priceError !== null} describedBy={`${priceId}-hint`} />
          <PriceHint id={`${priceId}-hint`} before={savedPrice} after={variant.price} error={priceError} />
        </div>
      </div>
      {isPromoOpen ? (
        <div className={ROW}>
          <div className="flex min-h-12 items-center gap-1">
            <label htmlFor={promoId} className="flex items-center gap-1.5 text-body-sm font-semibold text-danger-700">
              <Tag aria-hidden size={16} strokeWidth={1.75} /> {t('Promo')}
            </label>
            <button type="button" aria-label={t('Hapus promo {0}', variant.name)} onClick={onRemovePromo} className={`${btnGhost} w-11 px-0! text-muted`}>
              <X aria-hidden size={18} strokeWidth={1.75} />
            </button>
          </div>
          <div>
            <RupiahInput id={promoId} value={promo ?? null} onChange={onPromo} placeholder={t('Tanpa promo')} isInvalid={promoError !== null} describedBy={`${promoId}-hint`} />
            <PriceHint id={`${promoId}-hint`} before={promo ?? 0} after={promo} error={promoError} idle={saving} />
          </div>
        </div>
      ) : (
        <button type="button" aria-label={t('Atur harga promo {0}', variant.name)} onClick={onOpenPromo} className={`${btnGhost} -ml-3 self-start text-body-sm! text-brand-700!`}>
          <Plus aria-hidden size={16} strokeWidth={1.75} /> {t('Atur harga promo')}
        </button>
      )}
    </li>
  );
}
