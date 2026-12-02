import { useState } from 'react';
import toast from 'react-hot-toast';
import { PromoDates, PromoPriceField, PromoSwitch } from '../../../components/Promo/PromoFields';
import { RupiahInput } from '../../../components/ui/RupiahInput';
import { Sheet } from '../../../components/ui/Sheet';
import { btnPrimary, labelBase, sectionTitle } from '../../../components/ui/styles';
import { useAppData } from '../../../hooks/useAppData';
import { t } from '../../../i18n';
import type { OwnerAccess } from '../../../lib/permissions';
import { countPriceChanges, normalPriceError, promoPriceError, promoToSave } from '../../../lib/priceDraft';
import { activeVariants, hasVariants } from '../../../lib/productVariants';
import { changePrices, type PriceChange } from '../../../services/priceChange';
import type { BusinessDate, Id, Product, SalesMode, Store } from '../../../types';
import { PriceHint } from './PriceHint';
import { VariantPriceRow } from './VariantPriceRow';

interface PriceEditSheetProps {
  product: Product;
  store: Store;
  salesModes: readonly SalesMode[];
  /** Owner powers, or the one-time approval given in the "Stok & harga" sheet. */
  access: OwnerAccess;
  /** Business date, for the quick promo periods. */
  today: BusinessDate;
  onClose: () => void;
}

/** Problems that stop the save, first one shown in the footer. Field-level messages are drawn by the fields themselves. */
function draftProblems(draft: Product, promoOpen: ReadonlySet<Id>): string[] {
  const problems: string[] = [];
  const promo = draft.promo;
  if (hasVariants(draft)) {
    for (const v of activeVariants(draft)) {
      if (normalPriceError(v.price)) problems.push(t('Isi harga {0}.', v.name));
      if (promoOpen.has(v.id) && promoPriceError(v.price, promo?.variantPrices?.[v.id])) problems.push(t('Harga promo "{0}" harus lebih rendah dari harga normal.', v.name));
    }
  } else {
    if (normalPriceError(draft.basePrice)) problems.push(t('Isi harga normal.'));
    if (promo && promo.price === undefined) problems.push(t('Isi harga promo, atau matikan Harga promo.'));
    if (promo && promoPriceError(draft.basePrice, promo.price)) problems.push(t('Harga promo "{0}" harus lebih rendah dari harga normal.', draft.name));
  }
  if (promo?.startsOn && promo.endsOn && promo.endsOn < promo.startsOn) problems.push(t('Tanggal selesai promo sebelum tanggal mulai.'));
  return problems;
}

/**
 * "Ubah harga" for one menu item (ADR-036): normal price, per-mode prices, promo price. Lines already in a cart keep their price.
 * Every changed price says what it was ("Sebelumnya Rp18.000 · naik Rp2.000"), wrong prices are flagged at the field,
 * and the footer counts the changes; "Simpan harga" stays off until something changed and nothing is wrong.
 */
export function PriceEditSheet({ product, store, salesModes, access, today, onClose }: PriceEditSheetProps) {
  const { cashierId } = useAppData();
  const [draft, setDraft] = useState<Product>(product);
  const [isSaving, setIsSaving] = useState(false);
  const update = (patch: Partial<Product>) => setDraft((d) => ({ ...d, ...patch }));
  const priceModes = salesModes.filter((m) => m.priceRule === 'mode_price');
  const variants = activeVariants(draft);

  const setModePrice = (modeId: Id, price: number | null) => {
    const { [modeId]: _removed, ...rest } = draft.modePrices;
    update({ modePrices: price === null ? rest : { ...rest, [modeId]: price } });
  };
  const setVariantPrice = (variantId: Id, price: number) =>
    update({ variants: (draft.variants ?? []).map((v) => (v.id === variantId ? { ...v, price } : v)) });
  const setVariantPromo = (variantId: Id, price: number | null) => {
    const { [variantId]: _removed, ...rest } = draft.promo?.variantPrices ?? {};
    update({ promo: { ...(draft.promo ?? {}), variantPrices: price === null ? rest : { ...rest, [variantId]: price } } });
  };

  /** Variants whose promo field is open: those with a promo price, plus the ones whose "Atur harga promo" was tapped. */
  const [promoOpen, setPromoOpen] = useState<ReadonlySet<Id>>(() => new Set(Object.keys(product.promo?.variantPrices ?? {})));
  const openPromo = (variantId: Id) => {
    if (!draft.promo) update({ promo: {} });
    setPromoOpen((prev) => new Set(prev).add(variantId));
  };
  const closePromo = (variantId: Id) => {
    const { [variantId]: _removed, ...rest } = draft.promo?.variantPrices ?? {};
    const next = new Set(promoOpen);
    next.delete(variantId);
    setPromoOpen(next);
    update({ promo: next.size === 0 ? undefined : { ...(draft.promo ?? {}), variantPrices: rest } });
  };

  const changeCount = countPriceChanges(product, draft);
  const problems = draftProblems(draft, promoOpen);

  const save = async () => {
    setIsSaving(true);
    try {
      const promo = promoToSave(draft);
      const change: PriceChange = {
        basePrice: draft.basePrice,
        modePrices: draft.modePrices,
        ...(hasVariants(draft) ? { variants: Object.fromEntries(variants.map((v) => [v.id, { price: v.price, modePrices: v.modePrices ?? {} }])) } : {}),
        ...(promo ? { promo } : {}),
      };
      await changePrices(product.id, change, { store, actorId: cashierId, access });
      toast.success(t('Harga baru berlaku untuk pesanan berikutnya'));
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Gagal menyimpan.'));
    } finally {
      setIsSaving(false);
    }
  };

  const summary =
    problems.length > 0 ? (
      <span className="text-danger-700">{problems[0]}</span>
    ) : changeCount > 0 ? (
      <>
        <span className="font-semibold text-ink">{t('{0} harga berubah', changeCount)}</span> · {t('berlaku untuk pesanan berikutnya')}
      </>
    ) : (
      t('Belum ada perubahan')
    );

  return (
    <Sheet
      title={product.name}
      subtitle={t('Ubah harga')}
      isOpen
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          <p aria-live="polite" className="text-center text-[13px] text-muted">{summary}</p>
          <button type="button" disabled={isSaving || changeCount === 0 || problems.length > 0} onClick={() => void save()} className={`${btnPrimary} w-full`}>
            {isSaving ? t('Menyimpan…') : t('Simpan harga')}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {hasVariants(draft) ? (
          <>
            <section>
              <h3 className={sectionTitle}>{t('Harga varian')}</h3>
              <ul className="divide-y divide-line">
                {variants.map((variant) => (
                  <VariantPriceRow
                    key={variant.id}
                    variant={variant}
                    savedPrice={product.variants?.find((v) => v.id === variant.id)?.price ?? variant.price}
                    promo={draft.promo?.variantPrices?.[variant.id]}
                    isPromoOpen={draft.promo !== undefined && promoOpen.has(variant.id)}
                    onPrice={(price) => setVariantPrice(variant.id, price)}
                    onPromo={(price) => setVariantPromo(variant.id, price)}
                    onOpenPromo={() => openPromo(variant.id)}
                    onRemovePromo={() => closePromo(variant.id)}
                  />
                ))}
              </ul>
            </section>
            {draft.promo && promoOpen.size > 0 && (
              <section className="flex flex-col gap-3 border-t border-line pt-4">
                <h3 className={sectionTitle}>{t('Lama promo')}</h3>
                <PromoDates draft={draft} update={update} today={today} />
              </section>
            )}
          </>
        ) : (
          <>
            <div>
              <label htmlFor="edit-base-price" className={labelBase}>{t('Harga normal')}</label>
              <RupiahInput
                id="edit-base-price"
                size="lg"
                value={draft.basePrice || null}
                onChange={(v) => update({ basePrice: v ?? 0 })}
                isInvalid={normalPriceError(draft.basePrice) !== null}
                describedBy="edit-base-price-hint"
              />
              <PriceHint id="edit-base-price-hint" before={product.basePrice} after={draft.basePrice} error={normalPriceError(draft.basePrice)} />
            </div>
            {priceModes.map((mode) => (
              <div key={mode.id}>
                <label htmlFor={`edit-price-${mode.id}`} className={labelBase}>
                  {t('Harga')} {mode.name} <span className="font-normal text-muted">{t('(opsional)')}</span>
                </label>
                <RupiahInput
                  id={`edit-price-${mode.id}`}
                  value={draft.modePrices[mode.id] ?? null}
                  onChange={(v) => setModePrice(mode.id, v)}
                  placeholder={t('Ikut harga dasar')}
                  describedBy={`edit-price-${mode.id}-hint`}
                />
                {product.modePrices[mode.id] !== undefined && (
                  <PriceHint id={`edit-price-${mode.id}-hint`} before={product.modePrices[mode.id] ?? 0} after={draft.modePrices[mode.id]} />
                )}
              </div>
            ))}
            <div className="flex flex-col gap-3 border-t border-line pt-4">
              <PromoSwitch draft={draft} update={update} />
              {draft.promo && (
                <>
                  <PromoPriceField draft={draft} update={update} />
                  <h3 className={`${sectionTitle} mt-1`}>{t('Lama promo')}</h3>
                  <PromoDates draft={draft} update={update} today={today} />
                </>
              )}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
