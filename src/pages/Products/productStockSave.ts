import { isCountedRecipe, withCountedStock } from '../../services/stockItems';
import type { Id, Product, RecipeLine, StockItem } from '../../types';
import { t } from '../../i18n';
import type { StockMode } from './ProductStock';

const strip = <T extends { recipe?: RecipeLine[] }>(x: T): T => {
  const { recipe: _r, ...rest } = x;
  return rest as T;
};
const clean = (lines: RecipeLine[] | undefined, items: ReadonlyMap<Id, StockItem>) => (lines && !isCountedRecipe(lines, items) ? lines.filter((l) => l.qty > 0) : []);

/** Applies the "Stok & resep" choice to the product about to be saved (ADR-041). Returns new counted stock items to save. */
export async function applyStockMode(p: Product, mode: StockMode, items: ReadonlyMap<Id, StockItem>, minQty = 0): Promise<{ product: Product; newItems: StockItem[] }> {
  if (mode === 'none') return { product: { ...strip(p), variants: p.variants?.map(strip) }, newItems: [] };
  if (mode === 'count') {
    const { product, items: counted } = await withCountedStock(p, minQty);
    return { product, newItems: counted };
  }
  const recipe = clean(p.recipe, items);
  const variants = p.variants?.map((v) => {
    const own = clean(v.recipe, items);
    return own.length > 0 ? { ...v, recipe: own } : strip(v);
  });
  if (recipe.length === 0 && !variants?.some((v) => v.recipe?.length)) throw new Error(t('Tambahkan minimal satu bahan ke resep, atau pilih "Tanpa stok".'));
  return { product: { ...p, recipe, variants }, newItems: [] };
}
