import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet } from '../../components/ui/Sheet';
import { btnPrimary, btnSecondary, sectionTitle } from '../../components/ui/styles';
import { localDb } from '../../db/localDb';
import { fmtDateTime } from '../../lib/dates';
import { formatRupiah } from '../../lib/money';
import { formatStockQty, moveValue, toBase } from '../../lib/stock';
import { usedBy } from '../../services/stockItems';
import type { StockItem, StockLevel, StockMoveKind } from '../../types';
import { t } from '../../i18n';

const MAX_MOVES = 50;
export const MOVE_LABEL: Record<StockMoveKind, string> = {
  initial: t('Stok awal'),
  in: t('Stok masuk'),
  sale: t('Terjual'),
  void: t('Void'),
  refund: t('Refund'),
  opname: t('Opname'),
};

interface Props {
  item: StockItem;
  level: StockLevel | undefined;
  timeZone: string;
  onStockIn: () => void;
  onEdit: () => void;
  onClose: () => void;
}

/** One stock item: on hand, average cost, value, which menu uses it, and its latest moves (ADR-041). */
export function StockDetailSheet({ item, level, timeZone, onStockIn, onEdit, onClose }: Props) {
  const moves = useLiveQuery(async () => (await localDb.stockMoves.where('stockItemId').equals(item.id).toArray()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_MOVES), [item.id]);
  const uses = useLiveQuery(() => usedBy(item.storeId, item.id), [item.id]);
  const onHand = level?.onHand ?? 0;
  const avgPerUnit = Math.round((level?.avgCost ?? 0) * toBase(1, item.displayUnit));
  const facts = [
    { label: t('Stok sekarang'), value: formatStockQty(onHand, item.displayUnit), isNegative: onHand < 0 },
    { label: t('Harga rata-rata'), value: t('{0} / {1}', formatRupiah(avgPerUnit), item.displayUnit), isNegative: false },
    { label: t('Nilai stok'), value: formatRupiah(Math.max(0, moveValue(onHand, level?.avgCost ?? 0))), isNegative: false },
    { label: t('Batas menipis'), value: item.minQty > 0 ? formatStockQty(item.minQty, item.displayUnit) : '—', isNegative: false },
  ];

  return (
    <Sheet
      title={item.name}
      subtitle={item.kind === 'product' ? t('Produk dihitung per unit') : t('Bahan')}
      isOpen
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" className={btnSecondary} onClick={onEdit}>
            {t('Ubah')}
          </button>
          <button type="button" className={`${btnPrimary} flex-1`} onClick={onStockIn} disabled={!item.isActive}>
            {t('Stok masuk')}
          </button>
        </div>
      }
    >
      <dl className="grid grid-cols-2 gap-3">
        {facts.map((f) => (
          <div key={f.label} className="rounded-lg bg-subtle px-3 py-2.5">
            <dt className="text-meta text-muted">{f.label}</dt>
            <dd className={`num text-heading font-semibold ${f.isNegative ? 'text-danger-700' : 'text-ink'}`}>{f.value}</dd>
          </div>
        ))}
      </dl>
      <h3 className={`${sectionTitle} mt-5 mb-1.5`}>{t('Dipakai di')}</h3>
      <p className="text-body-sm text-ink-soft">{uses && uses.length > 0 ? uses.join(', ') : t('Belum dipakai di resep menu.')}</p>
      <h3 className={`${sectionTitle} mt-5 mb-1.5`}>{t('Riwayat stok')}</h3>
      {moves && moves.length > 0 ? (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {moves.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-body-sm font-semibold text-ink">
                  {MOVE_LABEL[m.kind]}
                  {m.reason ? ` · ${m.reason}` : ''}
                </p>
                <p className="truncate text-meta text-muted">
                  {fmtDateTime(m.createdAt, timeZone)}
                  {m.note ? ` · ${m.note}` : ''}
                </p>
              </div>
              <span className={`num text-body-sm font-semibold ${m.qty < 0 ? 'text-danger-700' : 'text-brand-700'}`}>
                {m.qty > 0 ? '+' : ''}
                {formatStockQty(m.qty, item.displayUnit)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-sm text-muted">{t('Belum ada perubahan stok.')}</p>
      )}
    </Sheet>
  );
}
