import { useLiveQuery } from 'dexie-react-hooks';
import { localDb } from '../db/localDb';
import type { Id, StockItem, StockLevel } from '../types';

export interface StockData {
  items: StockItem[];
  levels: Map<Id, StockLevel>;
}

/** Live stock items (active first, by name) and their cached levels (ADR-041). */
export function useStock(storeId: Id | null): StockData | undefined {
  return useLiveQuery(async () => {
    if (!storeId) return undefined;
    const [items, levels] = await Promise.all([localDb.stockItems.where('storeId').equals(storeId).toArray(), localDb.stockLevels.where('storeId').equals(storeId).toArray()]);
    return {
      items: items.filter((i) => !i.deletedAt).sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name, 'id')),
      levels: new Map(levels.map((l) => [l.stockItemId, l])),
    };
  }, [storeId]);
}
