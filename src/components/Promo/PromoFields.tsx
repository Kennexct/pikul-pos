import { RupiahInput } from '../ui/RupiahInput';
import { Switch } from '../ui/Switch';
import { helperText, inputBase, labelBase } from '../ui/styles';
import { t } from '../../i18n';
import { formatRupiah } from '../../lib/money';
import { savingPercent } from '../../lib/promo';
import type { Id, Product, ProductPromo } from '../../types';

interface PromoFieldsProps {
  draft: Product;
  update: (patch: Partial<Product>) => void;
}

/**
 * "Harga promo" (ADR-035): a lower price per product or per variant, with optional first and last day.
 * Used by the product form and by the cashier's "Ubah harga" sheet.
 */
export function PromoFields({ draft, update }: PromoFieldsProps) {
  const promo = draft.promo;
  const variants = draft.variants ?? [];
  const setPromo = (patch: Partial<ProductPromo>) => update({ promo: { ...(promo ?? {}), ...patch } });

  const setVariantPrice = (variantId: Id, price: number | null) => {
    const { [variantId]: _removed, ...rest } = promo?.variantPrices ?? {};
    setPromo({ variantPrices: price === null ? rest : { ...rest, [variantId]: price } });
  };
  const setDate = (key: 'startsOn' | 'endsOn', value: string) => {
    const next: ProductPromo = { ...(promo ?? {}) };
    if (value) next[key] = value;
    else delete next[key];
    update({ promo: next });
  };
  const hint = (normal: number, price: number | undefined) =>
    price !== undefined && price > 0 && price < normal ? t('Hemat {0}% dari {1}', savingPercent(normal, price), formatRupiah(normal)) : t('Harga normal {0}', formatRupiah(normal));

  return (
    <div className="flex flex-col gap-3">
      <Switch
        checked={promo !== undefined}
        onChange={(isOn) => update({ promo: isOn ? {} : undefined })}
        label={t('Harga promo')}
        description={t('Di kasir harga normal dicoret, harga promo tampil merah.')}
      />
      {promo !== undefined && (
        <>
          {variants.length === 0 ? (
            <div>
              <label htmlFor="promo-price" className={labelBase}>{t('Harga promo')}</label>
              <RupiahInput id="promo-price" value={promo.price ?? null} onChange={(v) => setPromo({ price: v ?? undefined })} />
              <p className={helperText}>{hint(draft.basePrice, promo.price)}</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {variants.map((variant) => (
                <li key={variant.id}>
                  <label htmlFor={`promo-${variant.id}`} className={labelBase}>{t('Promo {0}', variant.name)}</label>
                  <RupiahInput
                    id={`promo-${variant.id}`}
                    value={promo.variantPrices?.[variant.id] ?? null}
                    onChange={(v) => setVariantPrice(variant.id, v)}
                    placeholder={t('Tanpa promo')}
                  />
                  <p className={helperText}>{hint(variant.price, promo.variantPrices?.[variant.id])}</p>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="promo-start" className={labelBase}>{t('Mulai')} <span className="font-normal text-muted">{t('(opsional)')}</span></label>
              <input id="promo-start" type="date" value={promo.startsOn ?? ''} onChange={(e) => setDate('startsOn', e.target.value)} className={`${inputBase} num`} />
            </div>
            <div>
              <label htmlFor="promo-end" className={labelBase}>{t('Sampai')} <span className="font-normal text-muted">{t('(opsional)')}</span></label>
              <input id="promo-end" type="date" value={promo.endsOn ?? ''} min={promo.startsOn} onChange={(e) => setDate('endsOn', e.target.value)} className={`${inputBase} num`} />
            </div>
          </div>
          <p className={`${helperText} mt-0!`}>{t('Kosongkan tanggal agar promo berjalan sampai dimatikan. Harga mode lain (mis. Takeaway) ikut turun sebesar potongan yang sama.')}</p>
        </>
      )}
    </div>
  );
}
