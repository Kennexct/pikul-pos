import { useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil } from 'lucide-react';
import { PromoDates, PromoFields, PromoPriceField } from '../../../components/Promo/PromoFields';
import { RupiahInput } from '../../../components/ui/RupiahInput';
import { Sheet } from '../../../components/ui/Sheet';
import { btnGhost, btnPrimary, helperText, labelBase, sectionTitle } from '../../../components/ui/styles';
import { useAppData } from '../../../hooks/useAppData';
import { t } from '../../../i18n';
import { formatRupiah } from '../../../lib/money';
import type { OwnerAccess } from '../../../lib/permissions';
import { activeVariants, hasVariants } from '../../../lib/productVariants';
import { perUnit } from '../../../lib/quantity';
import { changePrices, type PriceChange } from '../../../services/priceChange';
import type { Id, Product, SalesMode, Store } from '../../../types';

interface PriceEditSheetProps {
  product: Product;
  store: Store;
  salesModes: readonly SalesMode[];
  /** Owner powers, or the one-time approval given in the "Stok & harga" sheet. */
  access: OwnerAccess;
  onClose: () => void;
}

/** "Ubah harga" for one menu item (ADR-036): normal price, per-mode prices, promo price. Lines already in a cart keep their price. */
export function PriceEditSheet({ product, store, salesModes, access, onClose }: PriceEditSheetProps) {
  const { cashierId } = useAppData();
  const [draft, setDraft] = useState<Product>(product);
  const [isSaving, setIsSaving] = useState(false);
  const update = (patch: Partial<Product>) => setDraft((d) => ({ ...d, ...patch }));
  const priceModes = salesModes.filter((m) => m.priceRule === 'mode_price');
  const variants = activeVariants(draft);
  const unit = perUnit(product.unit);

  const setModePrice = (modeId: Id, price: number | null) => {
    const { [modeId]: _removed, ...rest } = draft.modePrices;
    update({ modePrices: price === null ? rest : { ...rest, [modeId]: price } });
  };
  const setVariantPrice = (variantId: Id, price: number) =>
    update({ variants: (draft.variants ?? []).map((v) => (v.id === variantId ? { ...v, price } : v)) });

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

  const save = async () => {
    setIsSaving(true);
    try {
      const change: PriceChange = {
        basePrice: draft.basePrice,
        modePrices: draft.modePrices,
        ...(hasVariants(draft) ? { variants: Object.fromEntries(variants.map((v) => [v.id, { price: v.price, modePrices: v.modePrices ?? {} }])) } : {}),
        ...(draft.promo ? { promo: draft.promo } : {}),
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

  const now = (value: number) => <p className={helperText}>{t('Sekarang {0}', `${formatRupiah(value)}${unit}`)}</p>;

  return (
    <Sheet
      title={product.name}
      subtitle={t('Ubah harga')}
      isOpen
      onClose={onClose}
      footer={
        <button type="button" disabled={isSaving} onClick={() => void save()} className={`${btnPrimary} w-full`}>
          {t('Simpan harga')}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        {hasVariants(draft) ? (
          <section className="flex flex-col gap-3">
            <h3 className={sectionTitle}>{t('Harga varian')}</h3>
            {variants.map((variant) => {
              const before = product.variants?.find((v) => v.id === variant.id)?.price ?? variant.price;
              const isPromoOpen = draft.promo !== undefined && promoOpen.has(variant.id);
              return (
                <div key={variant.id} className="flex flex-col gap-2">
                  <div>
                    <label htmlFor={`edit-variant-${variant.id}`} className={labelBase}>{variant.name}</label>
                    <RupiahInput id={`edit-variant-${variant.id}`} value={variant.price || null} onChange={(v) => setVariantPrice(variant.id, v ?? 0)} />
                    {now(before)}
                  </div>
                  {isPromoOpen ? (
                    <div className="border-l-2 border-danger-200 pl-3">
                      <PromoPriceField draft={draft} update={update} variant={variant} />
                      <button type="button" aria-label={t('Hapus promo {0}', variant.name)} onClick={() => closePromo(variant.id)} className={`${btnGhost} -ml-3 text-body-sm text-danger-700!`}>
                        {t('Hapus promo')}
                      </button>
                    </div>
                  ) : (
                    <button type="button" aria-label={t('Atur harga promo {0}', variant.name)} onClick={() => openPromo(variant.id)} className={`${btnGhost} -ml-3 self-start text-body-sm text-brand-700!`}>
                      <Pencil aria-hidden size={16} /> {t('Atur harga promo')}
                    </button>
                  )}
                </div>
              );
            })}
            {draft.promo && promoOpen.size > 0 && (
              <div className="flex flex-col gap-3 border-t border-line pt-3">
                <PromoDates draft={draft} update={update} />
              </div>
            )}
          </section>
        ) : (
          <>
            <div>
              <label htmlFor="edit-base-price" className={labelBase}>{t('Harga normal')}</label>
              <RupiahInput id="edit-base-price" size="lg" value={draft.basePrice || null} onChange={(v) => update({ basePrice: v ?? 0 })} />
              {now(product.basePrice)}
            </div>
            {priceModes.map((mode) => (
              <div key={mode.id}>
                <label htmlFor={`edit-price-${mode.id}`} className={labelBase}>
                  {t('Harga')} {mode.name} <span className="font-normal text-muted">{t('(opsional)')}</span>
                </label>
                <RupiahInput id={`edit-price-${mode.id}`} value={draft.modePrices[mode.id] ?? null} onChange={(v) => setModePrice(mode.id, v)} placeholder={t('Ikut harga dasar')} />
              </div>
            ))}
            <div className="border-t border-line pt-3">
              <PromoFields draft={draft} update={update} />
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
