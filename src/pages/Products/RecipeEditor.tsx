import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { btnIcon, btnSecondarySm, inputBase } from '../../components/ui/styles';
import { formatRupiah } from '../../lib/money';
import { parseStockQty, unitSymbol } from '../../lib/stock';
import type { Id, RecipeLine, StockItem, StockLevel } from '../../types';
import { t } from '../../i18n';

interface Props {
  idPrefix: string;
  lines: RecipeLine[];
  onChange: (lines: RecipeLine[]) => void;
  items: readonly StockItem[];
  levels: ReadonlyMap<Id, StockLevel>;
  onNewItem: () => void;
}

const text = (n: number) => (n > 0 ? String(n).replace('.', ',') : '');

/** Ingredients for one unit sold, in base units (150 g, 15 ml, 1 pcs) (ADR-041). */
export function RecipeEditor({ idPrefix, lines, onChange, items, levels, onNewItem }: Props) {
  const [texts, setTexts] = useState<string[]>(() => lines.map((l) => text(l.qty)));
  const byId = new Map(items.map((i) => [i.id, i]));
  const choices = items.filter((i) => i.isActive && i.kind === 'ingredient');

  const set = (i: number, patch: Partial<RecipeLine>) => onChange(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const setQty = (i: number, raw: string) => {
    setTexts((ts) => ts.map((x, k) => (k === i ? raw : x)));
    set(i, { qty: parseStockQty(raw) ?? 0 });
  };
  const add = () => {
    const used = new Set(lines.map((l) => l.stockItemId));
    const next = choices.find((c) => !used.has(c.id)) ?? choices[0];
    if (!next) return onNewItem();
    onChange([...lines, { stockItemId: next.id, qty: 0 }]);
    setTexts((ts) => [...ts, '']);
  };
  const remove = (i: number) => {
    onChange(lines.filter((_, k) => k !== i));
    setTexts((ts) => ts.filter((_, k) => k !== i));
  };

  return (
    <div className="space-y-2">
      {lines.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {lines.map((l, i) => {
            const item = byId.get(l.stockItemId);
            const cost = l.qty * (levels.get(l.stockItemId)?.avgCost ?? 0);
            return (
              <li key={i} className="flex items-center gap-2 px-2 py-2">
                <select aria-label={t('Bahan {0}', i + 1)} className={`${inputBase} min-w-0 flex-1`} value={l.stockItemId} onChange={(e) => set(i, { stockItemId: e.target.value })}>
                  {!item?.isActive && item && <option value={item.id}>{item.name}</option>}
                  {choices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  id={`${idPrefix}-qty-${i}`}
                  inputMode="decimal"
                  aria-label={t('Jumlah {0}', item?.name ?? '')}
                  className={`${inputBase} num w-20 max-w-20 shrink-0 text-right ${l.qty <= 0 ? 'border-danger-600' : ''}`}
                  value={texts[i] ?? ''}
                  placeholder="0"
                  onChange={(e) => setQty(i, e.target.value)}
                />
                <span className="w-8 text-body-sm text-muted">{item ? unitSymbol(item.unit) : ''}</span>
                <span className="num hidden w-20 text-right text-body-sm text-ink-soft sm:block">{formatRupiah(Math.round(cost))}</span>
                <button type="button" className={btnIcon} aria-label={t('Hapus {0} dari resep', item?.name ?? '')} onClick={() => remove(i)}>
                  <X aria-hidden size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnSecondarySm} onClick={add}>
          <Plus aria-hidden size={16} /> {t('Tambah bahan')}
        </button>
        <button type="button" className={btnSecondarySm} onClick={onNewItem}>
          <Plus aria-hidden size={16} /> {t('Bahan baru')}
        </button>
      </div>
    </div>
  );
}
