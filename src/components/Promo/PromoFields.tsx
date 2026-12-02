import { RupiahInput } from '../ui/RupiahInput';
import { Switch } from '../ui/Switch';
import { helperText, inputBase, labelBase, option } from '../ui/styles';
import { t } from '../../i18n';
import { formatRupiah } from '../../lib/money';
import { matchingPromoPeriod, PROMO_PERIODS, promoPeriodDates, type PromoPeriod } from '../../lib/priceDraft';
import { savingPercent } from '../../lib/promo';
import type { BusinessDate, Product, ProductPromo, ProductVariant } from '../../types';

interface PromoFieldsProps {
  draft: Product;
  update: Update;
}

type Update = (patch: Partial<Product>) => void;

const setPromoOn = (draft: Product, update: Update, patch: Partial<ProductPromo>) => update({ promo: { ...(draft.promo ?? {}), ...patch } });

const hint = (normal: number, price: number | undefined) =>
  price !== undefined && price > 0 && price < normal ? t('Hemat {0}% dari {1}', savingPercent(normal, price), formatRupiah(normal)) : t('Harga normal {0}', formatRupiah(normal));

/** Saving line under a promo field, or a red "too high" line when the promo is not below the normal price. */
function PromoHint({ id, normal, price }: { id: string; normal: number; price: number | undefined }) {
  const isTooHigh = price !== undefined && price >= normal;
  return (
    <p id={id} className={`${helperText} ${isTooHigh ? 'text-danger-700!' : ''}`}>
      {isTooHigh ? t('Harus lebih rendah dari harga normal {0}.', formatRupiah(normal)) : hint(normal, price)}
    </p>
  );
}

/** The "Harga promo" switch. Off removes the promo. */
export function PromoSwitch({ draft, update }: PromoFieldsProps) {
  return (
    <Switch
      checked={draft.promo !== undefined}
      onChange={(isOn) => update({ promo: isOn ? {} : undefined })}
      label={t('Harga promo')}
      description={t('Di kasir harga normal dicoret, harga promo tampil merah.')}
    />
  );
}

/** One promo price field: the product's (no variant) or one variant's. Shown only while the promo is on. */
export function PromoPriceField({ draft, update, variant }: PromoFieldsProps & { variant?: ProductVariant }) {
  const promo = draft.promo;
  if (!promo) return null;
  if (!variant) {
    return (
      <div>
        <label htmlFor="promo-price" className={labelBase}>{t('Harga promo')}</label>
        <RupiahInput
          id="promo-price"
          value={promo.price ?? null}
          onChange={(v) => setPromoOn(draft, update, { price: v ?? undefined })}
          isInvalid={promo.price !== undefined && promo.price >= draft.basePrice}
          describedBy="promo-price-hint"
        />
        <PromoHint id="promo-price-hint" normal={draft.basePrice} price={promo.price} />
      </div>
    );
  }
  const setPrice = (price: number | null) => {
    const { [variant.id]: _removed, ...rest } = promo.variantPrices ?? {};
    setPromoOn(draft, update, { variantPrices: price === null ? rest : { ...rest, [variant.id]: price } });
  };
  return (
    <div>
      <label htmlFor={`promo-${variant.id}`} className={labelBase}>{t('Promo {0}', variant.name)}</label>
      <RupiahInput
        id={`promo-${variant.id}`}
        value={promo.variantPrices?.[variant.id] ?? null}
        onChange={setPrice}
        placeholder={t('Tanpa promo')}
        isInvalid={(promo.variantPrices?.[variant.id] ?? 0) >= variant.price}
        describedBy={`promo-${variant.id}-hint`}
      />
      <PromoHint id={`promo-${variant.id}-hint`} normal={variant.price} price={promo.variantPrices?.[variant.id]} />
    </div>
  );
}

const periodLabel = (period: PromoPeriod): string =>
  ({ open: t('Tanpa batas'), today: t('Hari ini saja'), week: t('7 hari'), month: t('Sampai akhir bulan') })[period];

/**
 * First and last day of the promo, both optional. Shown only while the promo is on.
 * With `today`, quick periods (Tanpa batas, Hari ini saja, 7 hari, Sampai akhir bulan) sit above the date fields.
 */
export function PromoDates({ draft, update, today }: PromoFieldsProps & { today?: BusinessDate }) {
  const promo = draft.promo;
  if (!promo) return null;
  const setDate = (key: 'startsOn' | 'endsOn', value: string) => {
    const next: ProductPromo = { ...promo };
    if (value) next[key] = value;
    else delete next[key];
    update({ promo: next });
  };
  const selected = today ? matchingPromoPeriod(promo, today) : null;
  const pickPeriod = (period: PromoPeriod) => {
    if (!today) return;
    const { startsOn: _s, endsOn: _e, ...rest } = promo;
    update({ promo: { ...rest, ...promoPeriodDates(period, today) } });
  };
  return (
    <>
      {today && (
        <div role="group" aria-label={t('Lama promo')} className="grid grid-cols-2 gap-2">
          {PROMO_PERIODS.map((period) => (
            <button key={period} type="button" aria-pressed={selected === period} onClick={() => pickPeriod(period)} className={option(selected === period)}>
              {periodLabel(period)}
            </button>
          ))}
        </div>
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
  );
}

/**
 * "Harga promo" (ADR-035): a lower price per product or per variant, with optional first and last day.
 * The product form uses this whole block; the cashier's "Ubah harga" sheet puts each variant's promo price
 * right under that variant's price (PromoPriceField) instead.
 */
export function PromoFields({ draft, update }: PromoFieldsProps) {
  const variants = draft.variants ?? [];
  return (
    <div className="flex flex-col gap-3">
      <PromoSwitch draft={draft} update={update} />
      {draft.promo !== undefined && (
        <>
          {variants.length === 0 ? (
            <PromoPriceField draft={draft} update={update} />
          ) : (
            <ul className="flex flex-col gap-3">
              {variants.map((variant) => (
                <li key={variant.id}>
                  <PromoPriceField draft={draft} update={update} variant={variant} />
                </li>
              ))}
            </ul>
          )}
          <PromoDates draft={draft} update={update} />
        </>
      )}
    </div>
  );
}
