import { useState } from 'react';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { btnLink, helperText, labelBase } from '../../components/ui/styles';
import { useAppData } from '../../hooks/useAppData';
import { formatRupiah } from '../../lib/money';
import { countedUnit, formatStockQty, recipeCost } from '../../lib/stock';
import { isCountedRecipe } from '../../services/stockItems';
import type { Id, Product, RecipeLine, StockItem, StockLevel } from '../../types';
import { t } from '../../i18n';
import { StockItemSheet } from '../Stock/StockItemSheet';
import { RecipeEditor } from './RecipeEditor';

export type StockMode = 'none' | 'count' | 'recipe';

/** How the saved product tracks stock today (ADR-041). */
export function stockModeOf(p: Product, items: ReadonlyMap<Id, StockItem>): StockMode {
  const all = [p.recipe, ...(p.variants ?? []).map((v) => v.recipe)].filter((r): r is RecipeLine[] => Boolean(r?.length));
  if (all.length === 0) return 'none';
  return all.every((r) => isCountedRecipe(r, items)) ? 'count' : 'recipe';
}

interface Props {
  draft: Product;
  update: (patch: Partial<Product>) => void;
  mode: StockMode;
  onMode: (mode: StockMode) => void;
  items: StockItem[];
  levels: ReadonlyMap<Id, StockLevel>;
  hasVariants: boolean;
}

/** "Stok & resep" in the product form (ADR-041): not tracked, counts itself, or a recipe of ingredients with live HPP. */
export function ProductStock({ draft, update, mode, onMode, items, levels, hasVariants }: Props) {
  const { store, cashierId } = useAppData();
  const [isNewItem, setIsNewItem] = useState(false);
  const [openVariant, setOpenVariant] = useState<Id | null>(null);
  const byId = new Map(items.map((i) => [i.id, i]));
  const canCount = countedUnit(draft.unit) !== null;
  const recipe = draft.recipe && !isCountedRecipe(draft.recipe, byId) ? draft.recipe : [];

  const hpp = (lines: RecipeLine[]) => Math.round(recipeCost(lines, levels));
  const margin = (cost: number, price: number) => (price > 0 && cost > 0 ? Math.round(((price - cost) / price) * 100) : null);
  const summary = (lines: RecipeLine[], price: number) => {
    const cost = hpp(lines);
    const m = margin(cost, price);
    return cost > 0 ? (m === null ? t('HPP per porsi {0}', formatRupiah(cost)) : t('HPP per porsi {0} · margin {1}%', formatRupiah(cost), m)) : t('HPP muncul setelah bahan punya harga (Stok masuk).');
  };
  const setVariantRecipe = (id: Id, lines: RecipeLine[] | undefined) =>
    update({ variants: (draft.variants ?? []).map((v) => (v.id === id ? (lines ? { ...v, recipe: lines } : (({ recipe: _r, ...rest }) => rest)(v)) : v)) });
  const counted = [draft.recipe, ...(draft.variants ?? []).map((v) => v.recipe)].flatMap((r) => (r && isCountedRecipe(r, byId) ? [r[0]!.stockItemId] : []));

  return (
    <section aria-labelledby="product-stock-title" className="space-y-3">
      <h3 id="product-stock-title" className={labelBase}>
        {t('Stok & resep')}
      </h3>
      <SegmentedControl
        label={t('Cara melacak stok')}
        value={mode}
        onChange={onMode}
        isFullWidth
        options={[
          { value: 'none', label: t('Tanpa stok') },
          ...(canCount ? [{ value: 'count' as const, label: t('Hitung') }] : []),
          { value: 'recipe', label: t('Resep') },
        ]}
      />
      {mode === 'count' && (
        <p className={helperText}>
          {counted.length > 0
            ? counted.map((id) => `${byId.get(id)?.name ?? ''}: ${formatStockQty(levels.get(id)?.onHand ?? 0, byId.get(id)?.displayUnit ?? 'pcs')}`).join(' · ')
            : hasVariants
              ? t('Setiap varian dihitung sendiri. Isi stoknya lewat Stok → Stok masuk setelah disimpan.')
              : t('Isi stoknya lewat Stok → Stok masuk setelah disimpan.')}
        </p>
      )}
      {mode === 'recipe' && (
        <>
          <p className="text-meta text-muted">{hasVariants ? t('Bahan untuk 1 porsi, untuk semua varian kecuali yang punya resep sendiri.') : t('Bahan untuk 1 porsi.')}</p>
          <RecipeEditor idPrefix="recipe" lines={recipe} onChange={(lines) => update({ recipe: lines })} items={items} levels={levels} onNewItem={() => setIsNewItem(true)} />
          {!hasVariants && <p className="rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-body-sm text-brand-700">{summary(recipe, draft.basePrice)}</p>}
          {hasVariants &&
            (draft.variants ?? []).map((v) => {
              const own = v.recipe && !isCountedRecipe(v.recipe, byId) ? v.recipe : undefined;
              return (
                <div key={v.id} className="rounded-lg border border-line px-3 py-2">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body font-semibold text-ink">{v.name || t('Varian')}</p>
                      <p className="text-meta text-muted">{own ? summary(own, v.price) : `${t('Pakai resep produk')} · ${summary(recipe, v.price)}`}</p>
                    </div>
                    {own ? (
                      <button type="button" className={btnLink} onClick={() => setVariantRecipe(v.id, undefined)}>
                        {t('Pakai resep produk')}
                      </button>
                    ) : (
                      <button type="button" className={btnLink} onClick={() => (setVariantRecipe(v.id, [...recipe]), setOpenVariant(v.id))}>
                        {t('Resep sendiri')}
                      </button>
                    )}
                  </div>
                  {own && (openVariant === v.id || own.length > 0) && (
                    <div className="mt-2">
                      <RecipeEditor idPrefix={`recipe-${v.id}`} lines={own} onChange={(lines) => setVariantRecipe(v.id, lines)} items={items} levels={levels} onNewItem={() => setIsNewItem(true)} />
                    </div>
                  )}
                </div>
              );
            })}
        </>
      )}
      {isNewItem && store && <StockItemSheet store={store} actorId={cashierId} item={null} onClose={() => setIsNewItem(false)} />}
    </section>
  );
}
