import { Lock, Pencil, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '../../../components/ui/EmptyState';
import { PromoPrice } from '../../../components/ui/PromoPrice';
import { SearchInput } from '../../../components/ui/SearchInput';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Sheet } from '../../../components/ui/Sheet';
import { useAppData } from '../../../hooks/useAppData';
import { t } from '../../../i18n';
import { formatRupiah } from '../../../lib/money';
import { activeVariants, hasVariants, isProductSoldOut } from '../../../lib/productVariants';
import { matchProduct } from '../../../lib/productSearch';
import { fromSalePrice, hasRunningPromo } from '../../../lib/promo';
import { perUnit } from '../../../lib/quantity';
import type { OwnerAccess } from '../../../lib/permissions';
import { canChangePrices } from '../../../services/priceChange';
import { requestOwnerApproval } from '../../../store/usePinPromptStore';
import type { BusinessDate, Product, SalesMode } from '../../../types';
import { PriceEditSheet } from './PriceEditSheet';
import { SoldOutList } from './SoldOutList';

type Tab = 'stock' | 'price';

interface StockPriceSheetProps {
  /** Products shown at the cashier (active ones). */
  products: readonly Product[];
  salesModes: readonly SalesMode[];
  today: BusinessDate;
  onClose: () => void;
}

/**
 * The red button on Kasir: "Stok habis" (any seller) and "Ubah harga" (ADR-036: owner, or the owner PIN once for
 * this sheet; the approval lasts as long as an owner unlock, then the PIN is asked again).
 */
export function StockPriceSheet({ products, salesModes, today, onClose }: StockPriceSheetProps) {
  const { store, access } = useAppData();
  const [tab, setTab] = useState<Tab>('stock');
  const [query, setQuery] = useState('');
  const [grant, setGrant] = useState<OwnerAccess | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const soldOutCount = products.filter(isProductSoldOut).length;
  const defaultMode = salesModes.find((m) => m.isDefault) ?? salesModes[0];

  const effective = grant !== null && store && canChangePrices(store, grant) ? grant : access;
  const isLocked = store ? !canChangePrices(store, effective) : true;

  const rows = useMemo(() => products.filter((p) => matchProduct(p, query) !== null), [products, query]);

  const openEdit = async (product: Product) => {
    if (!store) return;
    if (!isLocked) {
      setEditing(product);
      return;
    }
    const approval = await requestOwnerApproval(t('Ubah harga menu'));
    if (!approval) return;
    setGrant(approval);
    setEditing(product);
  };

  const priceLabel = (product: Product) => {
    if (!defaultMode) return null;
    if (hasVariants(product)) {
      const prices = activeVariants(product).map((v) => v.price);
      const low = Math.min(...prices);
      const high = Math.max(...prices);
      return <span className="num">{low === high ? formatRupiah(low) : `${formatRupiah(low)}–${formatRupiah(high).replace('Rp', '')}`}</span>;
    }
    const sale = fromSalePrice(product, defaultMode, today);
    return <PromoPrice price={sale.price} promoFrom={sale.promoFrom} suffix={perUnit(product.unit)} className="flex-col items-end! gap-0!" />;
  };

  return (
    <>
      <Sheet
        title={t('Stok & harga')}
        subtitle={soldOutCount > 0 ? t('{0} menu ditandai habis', soldOutCount) : t('Semua menu tersedia')}
        isOpen
        onClose={onClose}
        isFlush
      >
        <div className="px-5 pt-3">
          <SegmentedControl
            label={t('Stok atau harga')}
            isFullWidth
            value={tab}
            onChange={setTab}
            options={[
              { value: 'stock', label: t('Stok habis') },
              { value: 'price', label: t('Ubah harga') },
            ]}
          />
        </div>
        {tab === 'stock' ? (
          <SoldOutList products={products} />
        ) : (
          <>
            <div className="border-b border-line px-5 py-3">
              <SearchInput value={query} onChange={setQuery} placeholder={t('Cari menu…')} label={t('Cari menu untuk diubah harganya')} />
              {isLocked && (
                <p className="mt-2 flex items-center gap-1.5 text-[13px] text-muted">
                  <Lock aria-hidden size={14} /> {t('Butuh PIN pemilik untuk mengubah harga.')}
                </p>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-1">
              {rows.length === 0 ? (
                <EmptyState icon={SearchX} title={t('Menu tidak ditemukan')} description={t('Coba kata kunci lain.')} />
              ) : (
                <ul className="divide-y divide-line">
                  {rows.map((product) => (
                    <li key={product.id}>
                      <button
                        type="button"
                        onClick={() => void openEdit(product)}
                        aria-label={t('Ubah harga {0}', product.name)}
                        className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium text-ink">{product.name}</span>
                          <span className="flex items-center gap-2 text-[13px] text-muted">
                            {hasVariants(product) && t('{0} varian', product.variants?.length ?? 0)}
                            {hasRunningPromo(product, today) && <span className="font-semibold text-danger-700">{t('Promo')}</span>}
                          </span>
                        </span>
                        <span className="text-right text-[15px] text-ink-soft">{priceLabel(product)}</span>
                        <span aria-hidden className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-soft">
                          <Pencil size={18} strokeWidth={1.75} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </Sheet>
      {editing && store && (
        <PriceEditSheet product={editing} store={store} salesModes={salesModes} access={effective} today={today} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
