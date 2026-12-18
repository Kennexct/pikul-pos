import { localDb } from '../db/localDb';
import { replay } from '../lib/stock';
import type { Id, StockLevel } from '../types';

/**
 * Device-only cache of stock levels (ADR-041). Always derivable from the moves: rebuilt for the items a pull touched,
 * and for every item when the cache is empty (new device, restore, store switch).
 */

export async function rebuildLevels(itemIds: Iterable<Id>): Promise<void> {
  const ids = [...new Set(itemIds)];
  if (ids.length === 0) return;
  await localDb.transaction('rw', localDb.stockMoves, localDb.stockLevels, async () => {
    const rows: StockLevel[] = [];
    for (const id of ids) {
      const moves = await localDb.stockMoves.where('stockItemId').equals(id).toArray();
      const live = moves.filter((m) => !m.deletedAt);
      if (live.length === 0) continue;
      rows.push({ stockItemId: id, storeId: live[0]!.storeId, ...replay(live) });
    }
    await localDb.stockLevels.bulkPut(rows);
  });
}

/** Rebuilds everything when the cache was lost but moves exist. Cheap no-op otherwise. */
export async function ensureLevels(): Promise<void> {
  const [levels, moves] = await Promise.all([localDb.stockLevels.count(), localDb.stockMoves.count()]);
  if (levels > 0 || moves === 0) return;
  const ids = new Set<Id>();
  await localDb.stockMoves.each((m) => void ids.add(m.stockItemId));
  await rebuildLevels(ids);
}

export async function levelsMap(storeId: Id): Promise<Map<Id, StockLevel>> {
  const rows = await localDb.stockLevels.where('storeId').equals(storeId).toArray();
  return new Map(rows.map((r) => [r.stockItemId, r]));
}
