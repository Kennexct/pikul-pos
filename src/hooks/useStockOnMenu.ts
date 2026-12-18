import { useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { isOutOfStock, portionsLeft, recipeOf } from '../lib/stock';
import type { Id, Product, ProductVariant, Store, VariantGroup } from '../types';
import { t } from '../i18n';
import { useFeature } from './useFeature';
import { useStock } from './useStock';

const SHOW_LEFT_AT = 5;

export interface StockOnMenu {
  /** Products as the cashier sees them: Habis by stock is a sold-out flag when the store does not sell out-of-stock items. */
  products: Product[];
  /** Small label on a tile: "Stok habis" or "Sisa 3". */
  notes: Map<Id, string>;
  /** Warns once per item when an out-of-stock item is still sold (store rule on). */
  warn: (product: Product, variant: ProductVariant | undefined) => void;
}

/** Habis by stock on the Kasir (ADR-041). Derived from the cached levels; nothing is written to the product. */
const NO_GROUPS: readonly VariantGroup[] = [];

export function useStockOnMenu(store: Store | undefined, products: Product[] | undefined, groups: readonly VariantGroup[] = NO_GROUPS): StockOnMenu {
  const isOn = useFeature('stock');
  const stock = useStock(store?.id ?? null);
  const warned = useRef(new Set<string>());
  const sellWhenOut = store?.settings.sellWhenOutOfStock !== false;

  const view = useMemo(() => {
    const list = products ?? [];
    const notes = new Map<Id, string>();
    const outKeys = new Set<string>();
    if (!isOn || !stock || stock.levels.size === 0) return { products: list, notes, outKeys };
    const active = new Set(stock.items.filter((i) => i.isActive).map((i) => i.id));
    const out = (p: Product, v?: ProductVariant) => isOutOfStock(recipeOf(p, v?.id, [], groups), stock.levels, active);
    const mapped = list.map((p) => {
      if (p.variants?.length) {
        const outVariants = p.variants.filter((v) => out(p, v));
        outVariants.forEach((v) => outKeys.add(`${p.id}|${v.id}`));
        if (outVariants.length === 0) return p;
        if (outVariants.length === p.variants.length && sellWhenOut) notes.set(p.id, t('Stok habis'));
        return sellWhenOut ? p : { ...p, variants: p.variants.map((v) => (outVariants.includes(v) ? { ...v, isSoldOut: true } : v)) };
      }
      if (out(p)) {
        outKeys.add(p.id);
        if (sellWhenOut) notes.set(p.id, t('Stok habis'));
        return sellWhenOut ? p : { ...p, isSoldOut: true };
      }
      const left = portionsLeft(p.recipe ?? [], stock.levels);
      if (left !== null && left <= SHOW_LEFT_AT) notes.set(p.id, t('Sisa {0}', left));
      return p;
    });
    return { products: mapped, notes, outKeys };
  }, [isOn, stock, products, groups, sellWhenOut]);

  const warn = (product: Product, variant: ProductVariant | undefined) => {
    const key = variant ? `${product.id}|${variant.id}` : product.id;
    if (!view.outKeys.has(key) || warned.current.has(key)) return;
    warned.current.add(key);
    toast(t('Stok {0} habis di catatan. Tetap dijual; cek stok nanti.', variant ? `${product.name} – ${variant.name}` : product.name));
  };

  return { products: view.products, notes: view.notes, warn };
}
