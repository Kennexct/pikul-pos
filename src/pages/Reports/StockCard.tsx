import { useLiveQuery } from 'dexie-react-hooks';
import { card } from '../../components/ui/styles';
import { localDb } from '../../db/localDb';
import { useFeature } from '../../hooks/useFeature';
import { useStock } from '../../hooks/useStock';
import { formatRupiah } from '../../lib/money';
import { lowState, moveValue } from '../../lib/stock';
import type { Id } from '../../types';
import { t } from '../../i18n';

interface Props {
  storeId: Id;
  from: string;
  to: string;
}

/** Laporan → "Stok" (ADR-041): stock value now, items to check, HPP of stock sold and opname differences in the period. */
export function StockCard({ storeId, from, to }: Props) {
  const isOn = useFeature('stock');
  const stock = useStock(storeId);
  const moves = useLiveQuery(
    () => localDb.stockMoves.where('[storeId+businessDate]').between([storeId, from], [storeId, to], true, true).toArray(),
    [storeId, from, to],
  );
  if (!isOn || !stock || stock.items.length === 0 || !moves) return null;

  const active = stock.items.filter((i) => i.isActive);
  const value = active.reduce((s, i) => s + Math.max(0, moveValue(stock.levels.get(i.id)?.onHand ?? 0, stock.levels.get(i.id)?.avgCost ?? 0)), 0);
  const states = active.map((i) => lowState(i, stock.levels.get(i.id)));
  const sum = (kinds: string[]) => moves.filter((m) => kinds.includes(m.kind)).reduce((s, m) => s + m.value, 0);
  const used = -sum(['sale', 'void', 'refund']);
  const opname = sum(['opname']);
  const tiles = [
    { label: t('Nilai stok sekarang'), value: formatRupiah(value), tone: '' },
    { label: t('Bahan terpakai (HPP)'), value: formatRupiah(used), tone: '' },
    { label: t('Selisih opname'), value: `${opname > 0 ? '+' : ''}${formatRupiah(opname)}`, tone: opname < 0 ? 'text-danger-700' : '' },
  ];

  return (
    <section className={`${card} p-4 md:p-5`}>
      <h2 className="text-body font-semibold tracking-[-0.01em]">{t('Stok')}</h2>
      <p className="mb-3 text-meta text-muted">
        {t('{0} menipis · {1} habis. HPP menu dengan resep dihitung dari harga rata-rata bahan.', states.filter((s) => s === 'low').length, states.filter((s) => s === 'out').length)}
      </p>
      <dl className="grid grid-cols-3 gap-2 text-meta">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-md bg-subtle p-2.5">
            <dt className="text-muted">{x.label}</dt>
            <dd className={`num text-body font-semibold ${x.tone}`}>{x.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
