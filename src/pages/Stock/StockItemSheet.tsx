import { useState } from 'react';
import toast from 'react-hot-toast';
import { RupiahInput } from '../../components/ui/RupiahInput';
import { Sheet } from '../../components/ui/Sheet';
import { btnDanger, btnPrimary, helperText, inputBase, labelBase, option } from '../../components/ui/styles';
import { baseUnitOf, fromBase, parseStockQty, toBase } from '../../lib/stock';
import { stockIn } from '../../services/stock';
import { saveStockItem, setStockItemActive } from '../../services/stockItems';
import type { Store, StockDisplayUnit, StockItem } from '../../types';
import { t } from '../../i18n';
import { QtyField, UNIT_CHOICES } from './StockFields';
import { useStockGrant } from './useStockGrant';

interface Props {
  store: Store;
  actorId: string;
  item: StockItem | null;
  onClose: () => void;
}

const textOf = (n: number) => (n > 0 ? String(n).replace('.', ',') : '');

/** "Tambah bahan" / "Ubah bahan" (ADR-041). A new item may start with stock and its price; that start needs the stock rule. */
export function StockItemSheet({ store, actorId, item, onClose }: Props) {
  const { ensure } = useStockGrant();
  const [name, setName] = useState(item?.name ?? '');
  const [unit, setUnit] = useState<StockDisplayUnit>(item?.displayUnit ?? 'pcs');
  const [minText, setMinText] = useState(item ? textOf(fromBase(item.minQty, item.displayUnit)) : '');
  const [startText, setStartText] = useState('');
  const [startCost, setStartCost] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const isNew = item === null;
  const minQty = parseStockQty(minText || '0');
  const start = parseStockQty(startText || '0');
  const isValid = name.trim() !== '' && minQty !== null && start !== null;

  const save = async () => {
    if (!isValid) return;
    setBusy(true);
    try {
      const access = isNew && start > 0 ? await ensure() : null;
      if (isNew && start > 0 && !access) return;
      const saved = await saveStockItem(store.id, { id: item?.id, name, displayUnit: unit, minQty: toBase(minQty, unit) });
      if (access && start > 0) await stockIn({ stockItemId: saved.id, qty: toBase(start, unit), totalCost: startCost ?? undefined, note: t('Stok awal') }, { store, actorId, access }, 'initial');
      toast.success(t('{0} disimpan', saved.name));
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Gagal menyimpan bahan.'));
    } finally {
      setBusy(false);
    }
  };

  const archive = async () => {
    if (!item) return;
    await setStockItemActive(item.id, !item.isActive);
    toast.success(item.isActive ? t('{0} diarsipkan', item.name) : t('{0} dipakai lagi', item.name));
    onClose();
  };

  return (
    <Sheet
      title={isNew ? t('Tambah bahan') : t('Ubah bahan')}
      isOpen
      onClose={onClose}
      footer={
        <button type="button" className={`${btnPrimary} w-full`} disabled={!isValid || busy} onClick={() => void save()}>
          {busy ? t('Menyimpan…') : t('Simpan bahan')}
        </button>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="stock-name" className={labelBase}>
            {t('Nama bahan atau barang')}
          </label>
          <input id="stock-name" className={inputBase} value={name} autoFocus={isNew} placeholder={t('contoh: Beras, Telur, Es teh botol')} onChange={(e) => setName(e.target.value)} />
        </div>
        {isNew ? (
          <fieldset>
            <legend className={labelBase}>{t('Dihitung dalam')}</legend>
            <div className="flex flex-wrap gap-2">
              {UNIT_CHOICES.map((c) => (
                <button key={c.value} type="button" className={option(baseUnitOf(unit) === baseUnitOf(c.value))} aria-pressed={baseUnitOf(unit) === baseUnitOf(c.value)} onClick={() => setUnit(c.value)}>
                  {c.label}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}
        <div>
          <QtyField id="stock-min" label={t('Batas menipis')} text={minText} onText={setMinText} unit={unit} base={baseUnitOf(unit)} onUnit={setUnit} isInvalid={minQty === null} />
          <p className={helperText}>{t('Ditandai "Menipis" saat stok sampai batas ini. Kosongkan bila tidak perlu.')}</p>
        </div>
        {isNew && (
          <div className="grid gap-4 sm:grid-cols-2">
            <QtyField id="stock-start" label={t('Stok sekarang (opsional)')} text={startText} onText={setStartText} unit={unit} base={baseUnitOf(unit)} onUnit={setUnit} isInvalid={start === null} />
            <div>
              <label htmlFor="stock-start-cost" className={labelBase}>
                {t('Total harga beli')}
              </label>
              <RupiahInput id="stock-start-cost" value={startCost} onChange={setStartCost} placeholder="0" />
            </div>
          </div>
        )}
        {!isNew && item && (
          <button type="button" className={`${btnDanger} w-full`} onClick={() => void archive()}>
            {item.isActive ? t('Arsipkan bahan') : t('Pakai lagi')}
          </button>
        )}
      </div>
    </Sheet>
  );
}
