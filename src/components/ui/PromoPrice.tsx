import { t } from '../../i18n';
import { formatRupiah } from '../../lib/money';

interface PromoPriceProps {
  price: number;
  /** Normal price when `price` is a promo price (ADR-035): shown struck through, the promo price in red. */
  promoFrom?: number;
  /** "/kg" and the like. */
  suffix?: string;
  className?: string;
}

/** A price, or a promo pair: ~~Rp13.000~~ Rp10.000 (normal struck through in muted, promo in danger-700). */
export function PromoPrice({ price, promoFrom, suffix = '', className = '' }: PromoPriceProps) {
  if (promoFrom === undefined || promoFrom <= price) return <span className={`num ${className}`}>{formatRupiah(price)}{suffix}</span>;
  return (
    <span className={`num inline-flex flex-wrap items-baseline gap-x-1 ${className}`}>
      <s className="text-[0.9em] font-medium text-muted">
        <span className="sr-only">{t('Harga normal')} </span>
        {formatRupiah(promoFrom)}
      </s>
      <span className="text-danger-700">
        <span className="sr-only">{t('Harga promo')} </span>
        {formatRupiah(price)}{suffix}
      </span>
    </span>
  );
}
