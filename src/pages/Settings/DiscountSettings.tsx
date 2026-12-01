import { Pencil, Plus, Tag } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { EmptyState } from '../../components/ui/EmptyState';
import { PromoPrice } from '../../components/ui/PromoPrice';
import { Switch } from '../../components/ui/Switch';
import { btnIcon, btnSecondary, sectionTitle } from '../../components/ui/styles';
import { t } from '../../i18n';
import { getBusinessDate } from '../../lib/businessDate';
import { formatRupiah } from '../../lib/money';
import { activeVariants } from '../../lib/productVariants';
import { hasRunningPromo, isPromoRunning, promoPriceOf } from '../../lib/promo';
import { saveDiscount } from '../../services/discounts';
import type { Discount, Product, Store } from '../../types';
import { DiscountForm } from './DiscountForm';
import { SettingsSection } from './SettingsSection';

const valueLabel = (d: Discount) => (d.type === 'percent' ? `${d.value}%` : formatRupiah(d.value));

/** Pengaturan → Diskon & promo (ADR-035): saved promos for items and orders, and the menu items on a promo price. */
export function DiscountSettings({ store, discounts, products }: { store: Store; discounts: Discount[]; products: Product[] }) {
  const [editing, setEditing] = useState<Discount | 'new' | null>(null);
  const today = getBusinessDate(new Date(), store);
  const live = discounts.filter((d) => !d.deletedAt);
  const promoProducts = products.filter((p) => !p.deletedAt && p.isActive && p.promo !== undefined && (hasRunningPromo(p, today) || (p.promo.startsOn ?? '') > today));

  const toggle = async (discount: Discount, isActive: boolean) => {
    try {
      await saveDiscount({ ...discount, isActive });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Gagal menyimpan.'));
    }
  };

  const group = (scope: Discount['scope'], title: string) => {
    const rows = live.filter((d) => d.scope === scope);
    return (
      <div>
        <h3 className={`${sectionTitle} mb-1`}>{title}</h3>
        {rows.length === 0 ? (
          <p className="py-2 text-[14px] text-muted">{t('Belum ada.')}</p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((discount) => (
              <li key={discount.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Switch
                    checked={discount.isActive}
                    onChange={(isActive) => void toggle(discount, isActive)}
                    label={discount.name}
                    description={`${valueLabel(discount)}${discount.isActive ? '' : ` · ${t('nonaktif')}`}`}
                  />
                </div>
                <button type="button" onClick={() => setEditing(discount)} aria-label={t('Ubah promo {0}', discount.name)} className={btnIcon}>
                  <Pencil aria-hidden size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  return (
    <>
      <SettingsSection title={t('Promo tersimpan')} description={t('Muncul di sheet diskon kasir. Promo dari pemilik tidak perlu PIN, berapa pun besarnya.')}>
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 text-[14px] text-muted">
              {live.length === 0 ? t('Belum ada promo tersimpan.') : t('{0} dari {1} promo aktif.', live.filter((d) => d.isActive).length, live.length)}
            </p>
            <button type="button" onClick={() => setEditing('new')} className={`${btnSecondary} h-11 shrink-0 text-[14px]`}>
              <Plus aria-hidden size={17} /> {t('Tambah promo')}
            </button>
          </div>
          {group('item', t('Untuk item'))}
          {group('order', t('Untuk total transaksi'))}
        </div>
      </SettingsSection>

      <SettingsSection title={t('Menu dengan harga promo')} description={t('Atur harga promo di Produk atau di tombol Stok & harga pada Kasir.')}>
        {promoProducts.length === 0 ? (
          <EmptyState icon={Tag} title={t('Belum ada harga promo')} description={t('Buka produk, nyalakan Harga promo, lalu isi harga dan tanggalnya.')} />
        ) : (
          <ul className="divide-y divide-line">
            {promoProducts.map((product) => {
              const variant = activeVariants(product).find((v) => promoPriceOf(product, v) !== null);
              const promo = promoPriceOf(product, variant);
              const normal = variant ? variant.price : product.basePrice;
              const when = !isPromoRunning(product.promo, today)
                ? t('mulai {0}', product.promo?.startsOn ?? '')
                : product.promo?.endsOn
                  ? t('s/d {0}', product.promo.endsOn)
                  : t('tanpa batas waktu');
              return (
                <li key={product.id} className="flex min-h-14 items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{variant ? `${product.name} – ${variant.name}` : product.name}</span>
                    <span className="num block text-[13px] text-muted">{when}</span>
                  </span>
                  {promo !== null && <PromoPrice price={promo} promoFrom={normal} className="flex-col items-end! gap-0! text-[15px] font-semibold" />}
                </li>
              );
            })}
          </ul>
        )}
      </SettingsSection>

      {editing && <DiscountForm key={editing === 'new' ? 'new' : editing.id} storeId={store.id} discount={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
