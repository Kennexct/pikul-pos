# DBA — stock foundation (v0.33.0, ADR-041)

- No Neon migration: `stockItems` and `stockMoves` ride the generic `sync_records` table (ADR-025). Server `syncTypes.ts` lists the two tables.
- Moves are append-only, so last-write-wins never loses a concurrent decrement: two devices selling the same egg write two different move rows.
- On-hand and moving-average cost are derived by replaying moves per item in `(createdAt, id)` order; each device caches the result in Dexie `stockLevels` (key `stockItemId`, index `storeId`), rebuilt for affected items after a local write or a pull, and fully by `ensureLevels()` at start.
- Dexie v8 indexes: `stockMoves: id, storeId, stockItemId, refId, [storeId+businessDate]` (detail history, void/refund lookup, report by day).
- Money: move `value` whole Rupiah; `unitCost`/avgCost per base unit up to 4 decimals.
- Volume: one move per recipe line per sale; a busy warung (300 sales × 3 lines) adds ~1k rows/day. Replay per item is linear; a snapshot move can be added later if a store reaches ~100k moves per item.
