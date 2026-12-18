import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { SearchInput } from '../../components/ui/SearchInput';
import { Sheet } from '../../components/ui/Sheet';
import { btnPrimary, helperText, inputBase, labelBase, option } from '../../components/ui/styles';
import { formatRupiah } from '../../lib/money';
import { formatStockQty, moveValue, parseStockQty, roundQty, toBase, unitSymbol } from '../../lib/stock';
import { saveOpname } from '../../services/stock';
import type { Id, StockItem, StockLevel, Store } from '../../types';
import { t } from '../../i18n';
import { useStockGrant } from './useStockGrant';

const REASONS = [t('Hitung ulang'), t('Hilang'), t('Rusak'), t('Lainnya')] as const;

interface Props {
  store: Store;
  actorId: Id;
  items: StockItem[];
  levels: ReadonlyMap<Id, StockLevel>;
  onClose: () => void;
}

/** Stock opname (ADR-041): type what was counted; only changed items get a move. */
export function OpnameSheet({ store, actorId, items, levels, onClose }: Props) {
  const { ensure } = useStockGrant();
  const [counts, setCounts] = useState<Record<Id, string>>({});
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState<string>(REASONS[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useMemo(() => items.filter((i) => i.isActive), [items]);
  const shown = active.filter((i) => i.name.toLowerCase().includes(query.trim().toLowerCase()));

  const diffs = active.flatMap((i) => {
    const text = counts[i.id] ?? '';
    const counted = text.trim() === '' ? null : parseStockQty(text);
    if (counted === null) return [];
    const lv = levels.get(i.id);
    const diff = roundQty(toBase(counted, i.displayUnit) - (lv?.onHand ?? 0));
    return [{ item: i, counted: toBase(counted, i.displayUnit), diff, value: moveValue(diff, lv?.avgCost ?? 0) }];
  });
  const changed = diffs.filter((d) => d.diff !== 0);
  const hasInvalid = active.some((i) => (counts[i.id] ?? '').trim() !== '' && parseStockQty(counts[i.id]!) === null);
  const total = changed.reduce((s, d) => s + d.value, 0);

  const save = async () => {
    setBusy(true);
    try {
      const access = await ensure();
      if (!access) return;
      const n = await saveOpname(
        diffs.map((d) => ({ stockItemId: d.item.id, counted: d.counted })),
        reason,
        note,
        { store, actorId, access },
      );
      toast.success(n === 0 ? t('Semua stok sesuai.') : t('Opname tersimpan: {0} bahan berubah.', n));
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Gagal menyimpan opname.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={t('Opname stok')}
      subtitle={t('Isi jumlah yang Anda hitung. Yang dikosongkan tidak berubah.')}
      isOpen
      isWide
      onClose={onClose}
      footer={
        <div className="space-y-2">
          <p className="text-body-sm text-ink-soft" aria-live="polite">
            {changed.length === 0 ? t('Belum ada selisih') : t('{0} bahan berubah · selisih {1}', changed.length, `${total > 0 ? '+' : ''}${formatRupiah(total)}`)}
          </p>
          <button type="button" className={`${btnPrimary} w-full`} disabled={diffs.length === 0 || hasInvalid || busy} onClick={() => void save()}>
            {busy ? t('Menyimpan…') : t('Simpan opname')}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {active.length > 8 && <SearchInput value={query} onChange={setQuery} placeholder={t('Cari bahan…')} label={t('Cari bahan')} />}
        <ul className="divide-y divide-line rounded-lg border border-line">
          {shown.map((i) => {
            const lv = levels.get(i.id);
            const d = diffs.find((x) => x.item.id === i.id);
            return (
              <li key={i.id} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-semibold text-ink">{i.name}</p>
                  <p className="text-meta text-muted">{t('Tercatat {0}', formatStockQty(lv?.onHand ?? 0, i.displayUnit))}</p>
                  {d && (
                    <p className={`num text-meta font-semibold ${d.diff < 0 ? 'text-danger-700' : 'text-ink-soft'}`}>
                      {d.diff === 0 ? t('Sesuai') : `${d.diff > 0 ? '+' : ''}${formatStockQty(d.diff, i.displayUnit)} · ${d.value > 0 ? '+' : ''}${formatRupiah(d.value)}`}
                    </p>
                  )}
                </div>
                <input
                  inputMode="decimal"
                  aria-label={t('Hitungan {0}', i.name)}
                  className={`${inputBase} num w-24 max-w-24 shrink-0 text-right`}
                  placeholder={t('Hitung')}
                  value={counts[i.id] ?? ''}
                  onChange={(e) => setCounts((c) => ({ ...c, [i.id]: e.target.value }))}
                />
                <span className="w-10 text-body-sm text-muted">{unitSymbol(i.displayUnit)}</span>
              </li>
            );
          })}
        </ul>
        <fieldset>
          <legend className={labelBase}>{t('Alasan')}</legend>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button key={r} type="button" className={option(reason === r)} aria-pressed={reason === r} onClick={() => setReason(r)}>
                {r}
              </button>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="opname-note" className={labelBase}>
            {t('Catatan')}
          </label>
          <input id="opname-note" className={inputBase} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
          <p className={helperText}>{t('Selisih dinilai dengan harga rata-rata dan tercatat di riwayat stok.')}</p>
        </div>
      </div>
    </Sheet>
  );
}
