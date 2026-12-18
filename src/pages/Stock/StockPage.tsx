import { Boxes, ClipboardCheck, PackagePlus, PackageSearch, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FeatureLock } from '../../components/Access/FeatureLock';
import { PageHeader } from '../../components/Layout/PageHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingScreen } from '../../components/ui/LoadingScreen';
import { SearchInput } from '../../components/ui/SearchInput';
import { badgeDanger, badgeNeutral, badgeWarn, btnPrimary, btnSecondary, card, option } from '../../components/ui/styles';
import { useAppData } from '../../hooks/useAppData';
import { useFeature } from '../../hooks/useFeature';
import { useStock } from '../../hooks/useStock';
import { formatRupiah } from '../../lib/money';
import { formatStockQty, lowState, moveValue, type LowState } from '../../lib/stock';
import { useSessionStore } from '../../store/useSessionStore';
import type { Id, StockItem } from '../../types';
import { t } from '../../i18n';
import { OpnameSheet } from './OpnameSheet';
import { StockDetailSheet } from './StockDetailSheet';
import { StockInSheet } from './StockInSheet';
import { StockItemSheet } from './StockItemSheet';

type Filter = 'all' | 'ingredient' | 'product' | 'low' | 'out' | 'archived';
type Dialog = { kind: 'item'; item: StockItem | null } | { kind: 'detail'; id: Id } | { kind: 'in'; id?: Id } | { kind: 'opname' } | null;

const BADGE: Record<LowState, { className: string; label: string } | null> = {
  ok: null,
  none: { className: badgeNeutral, label: t('Belum ada stok') },
  low: { className: badgeWarn, label: t('Menipis') },
  out: { className: badgeDanger, label: t('Habis') },
};

/** Kelola → Stok (ADR-041): what is on hand, its value, what runs low; stock in, opname, item history. */
export function StockPage() {
  const isOn = useFeature('stock');
  const storeId = useSessionStore((s) => s.storeId);
  const { store, cashierId } = useAppData();
  const data = useStock(storeId);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [dialog, setDialog] = useState<Dialog>(null);

  const rows = useMemo(() => {
    if (!data) return [];
    return data.items.map((item) => {
      const lv = data.levels.get(item.id);
      return { item, lv, state: lowState(item, lv), value: Math.max(0, moveValue(lv?.onHand ?? 0, lv?.avgCost ?? 0)) };
    });
  }, [data]);

  if (!isOn) return <FeatureLock feature="stock" note={t('Penjualan tetap mengurangi stok, jadi angkanya tetap benar saat Anda upgrade.')} />;
  if (!store || !data) return <LoadingScreen />;

  const active = rows.filter((r) => r.item.isActive);
  const count = (f: Filter) => rows.filter((r) => matches(r, f)).length;
  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => matches(r, filter) && (!q || r.item.name.toLowerCase().includes(q)));
  const totalValue = active.reduce((s, r) => s + r.value, 0);
  const lowCount = count('low');
  const outCount = count('out');
  const current = dialog?.kind === 'detail' ? data.items.find((i) => i.id === dialog.id) : undefined;
  const filters: Array<{ value: Filter; label: string }> = [
    { value: 'all', label: t('Semua') },
    { value: 'ingredient', label: t('Bahan') },
    { value: 'product', label: t('Produk') },
    { value: 'low', label: t('Menipis') },
    { value: 'out', label: t('Habis') },
    { value: 'archived', label: t('Arsip') },
  ];

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title={t('Stok')}
        description={t('{0} bahan dan produk dilacak', active.length)}
        actions={
          <button type="button" aria-label={t('Tambah bahan')} className={`${btnPrimary} h-11`} onClick={() => setDialog({ kind: 'item', item: null })}>
            <Plus aria-hidden size={18} /> <span className="hidden sm:inline">{t('Bahan')}</span>
          </button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto p-4 md:px-8 md:py-6">
        {data.items.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title={t('Belum ada bahan')}
            description={t('Tambahkan bahan seperti beras atau telur, lalu pasang resep di Produk. Produk siap jual (minuman botol) bisa dihitung langsung dari form produk.')}
            action={
              <button type="button" className={btnPrimary} onClick={() => setDialog({ kind: 'item', item: null })}>
                {t('Tambah bahan')}
              </button>
            }
          />
        ) : (
          <>
            <div className="mb-4 grid grid-cols-2 gap-3">
              <div className={`${card} px-4 py-3`}>
                <p className="text-meta text-muted">{t('Nilai stok')}</p>
                <p className="num text-amount font-semibold text-ink">{formatRupiah(totalValue)}</p>
              </div>
              <div className={`${card} px-4 py-3`}>
                <p className="text-meta text-muted">{t('Perlu dicek')}</p>
                <p className="text-amount font-semibold text-ink">{lowCount + outCount === 0 ? t('Aman') : t('{0} menipis · {1} habis', lowCount, outCount)}</p>
              </div>
            </div>
            <div className="mb-3 flex flex-wrap gap-2">
              <button type="button" className={btnSecondary} onClick={() => setDialog({ kind: 'in' })} disabled={active.length === 0}>
                <PackagePlus aria-hidden size={18} /> {t('Stok masuk')}
              </button>
              <button type="button" className={btnSecondary} onClick={() => setDialog({ kind: 'opname' })} disabled={active.length === 0}>
                <ClipboardCheck aria-hidden size={18} /> {t('Opname')}
              </button>
            </div>
            <div className="mb-3 max-w-md">
              <SearchInput value={query} onChange={setQuery} placeholder={t('Cari bahan atau produk…')} label={t('Cari stok')} />
            </div>
            <div className="scroll-x mb-3 flex gap-2">
              {filters.map((f) => (
                <button key={f.value} type="button" className={`${option(filter === f.value)} shrink-0`} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
                  {f.label} <span className="num text-muted">{count(f.value)}</span>
                </button>
              ))}
            </div>
            <div className={`${card} overflow-hidden`}>
              <ul className="divide-y divide-line">
                {shown.map(({ item, lv, state, value }) => {
                  const badge = item.isActive ? BADGE[state] : { className: badgeNeutral, label: t('Arsip') };
                  return (
                    <li key={item.id}>
                      <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-subtle" onClick={() => setDialog({ kind: 'detail', id: item.id })}>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-body font-semibold text-ink">{item.name}</span>
                            {badge && <span className={`${badge.className} shrink-0`}>{badge.label}</span>}
                          </span>
                          <span className="block text-meta text-muted">{item.kind === 'product' ? t('Produk') : t('Bahan')}</span>
                        </span>
                        <span className="text-right">
                          <span className={`num block text-body font-semibold ${(lv?.onHand ?? 0) < 0 ? 'text-danger-700' : 'text-ink'}`}>{formatStockQty(lv?.onHand ?? 0, item.displayUnit)}</span>
                          <span className="num block text-meta text-muted">{formatRupiah(value)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {shown.length === 0 && <EmptyState icon={PackageSearch} title={t('Tidak ditemukan')} description={t('Coba nama atau filter lain.')} />}
            </div>
          </>
        )}
      </div>

      {dialog?.kind === 'item' && <StockItemSheet store={store} actorId={cashierId} item={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'in' && <StockInSheet store={store} actorId={cashierId} items={data.items} levels={data.levels} startId={dialog.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'opname' && <OpnameSheet store={store} actorId={cashierId} items={data.items} levels={data.levels} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'detail' && current && (
        <StockDetailSheet
          item={current}
          level={data.levels.get(current.id)}
          timeZone={store.timezone}
          onStockIn={() => setDialog({ kind: 'in', id: current.id })}
          onEdit={() => setDialog({ kind: 'item', item: current })}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
}

function matches(r: { item: StockItem; state: LowState }, f: Filter): boolean {
  if (f === 'archived') return !r.item.isActive;
  if (!r.item.isActive) return false;
  if (f === 'ingredient' || f === 'product') return r.item.kind === f;
  if (f === 'low' || f === 'out') return r.state === f;
  return true;
}
