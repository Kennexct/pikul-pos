import { useState } from 'react';
import toast from 'react-hot-toast';
import { RupiahInput } from '../../components/ui/RupiahInput';
import { Sheet } from '../../components/ui/Sheet';
import { btnPrimary, helperText, inputBase, labelBase } from '../../components/ui/styles';
import { formatRupiah } from '../../lib/money';
import { baseUnitOf, formatStockQty, parseStockQty, toBase } from '../../lib/stock';
import { stockIn } from '../../services/stock';
import type { Id, StockDisplayUnit, StockItem, StockLevel, Store } from '../../types';
import { t } from '../../i18n';
import { QtyField } from './StockFields';
import { useStockGrant } from './useStockGrant';

interface Props {
  store: Store;
  actorId: Id;
  items: StockItem[];
  levels: ReadonlyMap<Id, StockLevel>;
  startId?: Id;
  onClose: () => void;
}

/** "Stok masuk" until Pembelian exists (ADR-041): quantity and what was paid; the paid price moves the average cost. */
export function StockInSheet({ store, actorId, items, levels, startId, onClose }: Props) {
  const { ensure } = useStockGrant();
  const active = items.filter((i) => i.isActive);
  const [itemId, setItemId] = useState<Id>(startId ?? active[0]?.id ?? '');
  const item = active.find((i) => i.id === itemId);
  const [unit, setUnit] = useState<StockDisplayUnit>(item?.displayUnit ?? 'pcs');
  const [qtyText, setQtyText] = useState('');
  const [cost, setCost] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const qty = parseStockQty(qtyText);
  const base = item && qty ? toBase(qty, baseUnitOf(unit) === item.unit ? unit : item.displayUnit) : 0;
  const lv = item ? levels.get(item.id) : undefined;

  const pick = (id: Id) => {
    setItemId(id);
    const next = active.find((i) => i.id === id);
    if (next) setUnit(next.displayUnit);
  };

  const save = async () => {
    if (!item || base <= 0) return;
    setBusy(true);
    try {
      const access = await ensure();
      if (!access) return;
      await stockIn({ stockItemId: item.id, qty: base, totalCost: cost ?? undefined, note }, { store, actorId, access });
      toast.success(t('Stok {0} bertambah {1}.', item.name, formatStockQty(base, item.displayUnit)));
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Gagal menyimpan stok.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={t('Stok masuk')}
      isOpen
      onClose={onClose}
      footer={
        <button type="button" className={`${btnPrimary} w-full`} disabled={!item || base <= 0 || busy} onClick={() => void save()}>
          {busy ? t('Menyimpan…') : t('Simpan stok masuk')}
        </button>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="in-item" className={labelBase}>
            {t('Bahan')}
          </label>
          <select id="in-item" className={inputBase} value={itemId} onChange={(e) => pick(e.target.value)}>
            {active.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
          {item && <p className={helperText}>{t('Sekarang {0}', formatStockQty(lv?.onHand ?? 0, item.displayUnit))}</p>}
        </div>
        {item && <QtyField id="in-qty" label={t('Jumlah masuk')} text={qtyText} onText={setQtyText} unit={unit} base={item.unit} onUnit={setUnit} isInvalid={qtyText !== '' && qty === null} />}
        <div>
          <label htmlFor="in-cost" className={labelBase}>
            {t('Total harga beli')}
          </label>
          <RupiahInput id="in-cost" value={cost} onChange={setCost} placeholder="0" />
          <p className={helperText}>
            {cost && base > 0 && item
              ? t('{0} per {1} · HPP memakai harga rata-rata', formatRupiah(Math.round((cost / base) * toBase(1, item.displayUnit))), item.displayUnit)
              : t('Kosongkan bila tidak tahu; harga rata-rata tetap.')}
          </p>
        </div>
        <div>
          <label htmlFor="in-note" className={labelBase}>
            {t('Catatan')}
          </label>
          <input id="in-note" className={inputBase} value={note} maxLength={120} placeholder={t('contoh: Pasar pagi')} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
    </Sheet>
  );
}
