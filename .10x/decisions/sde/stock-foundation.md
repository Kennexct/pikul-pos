# SDE — stock foundation

## v0.32.0 Fitur per paket (2026-12-18)
- `src/lib/features.ts` (ids, labels, `featuresFromClaim`), `server/features.ts` (map check/read, `paidPlanId`, `enabledFeatures`, `featuresFor`).
- `server/auth.ts session()` signs `features` and returns them on `account`; `server/pass.ts` adds the claim only when given.
- `server/settings.ts`: GET adds `features`, `planFeatures`; POST `{ planFeatures }` replaces the map (audit `settings.plan_features`). No new route.
- `server/billing.ts overview`: `featurePlans` (plan names on sale per feature) for the app's locked page.
- App: `PassClaims.features`, `hooks/useFeature.ts`, `components/Access/FeatureLock.tsx` (first user: Stok page in v0.33.0).
- Admin: `src/admin/PlanFeatures.tsx` under the plan cards (read-only until Ubah).
- Deviation: the save goes through `POST /api/admin/settings` instead of a new `plan-features` route (ADR-040 text updated by this note).
- Tests: `server/features.test.ts` (5), `accessPass.test.ts` claim parsing. e2e `v35.py`.

## v0.33.0 Stok & HPP (2026-12-18)
- Types in `src/types/stock.ts` (`StockItem`, `StockMove`, `StockLevel`, units, `STOCK_MOVE_KINDS`); `RecipeLine` + `recipe?` on Product, ProductVariant, VariantOption. `SYNC_TABLES` + `OutboxEntry` moved to `src/types/syncTables.ts` (index.ts re-exports; kept under 400 lines).
- Dexie v8: `stockItems`, `stockMoves` (synced), `stockLevels` (device cache, not synced, not backed up).
- Rules `src/lib/stock.ts` (units, replay with moving average, recipe resolution, HPP, portions left, low/out states, qty parse/format). Services `services/stock.ts` (sale/void/refund moves, stock in, opname with audit event, PIN rule), `services/stockLevels.ts` (rebuild cache), `services/stockItems.ts` (items, counted products).
- Sale: `completeOrder` → `commitSale` writes the order and its `sale` moves in one Dexie transaction. Void returns everything; refund returns only with "Kembalikan ke stok" (default on for counted products, off for recipes). Pulled moves rebuild the cache.
- UI: Kelola → Stok (`pages/Stock/*`, behind `FeatureLock`), "Stok & resep" in the product form (`ProductStock`, `RecipeEditor`, `productStockSave`), Kasir "Sisa N" / "Stok habis" / Habis (`hooks/useStockOnMenu`), setting "Saat stok habis" (Mode Penjualan tab), rule "Stok masuk dan opname" (Staf & PIN), refund switch, Laporan Stok card. New shared class `badgeDanger`.
- Deviations: segment labels shortened to "Tanpa stok / Hitung / Resep" (phone width). Recipes on add-on options (`VariantOption.recipe`) are counted at sale but have no editor yet (tech debt, next release). Help articles not written yet.
- Tests: `lib/stock.test.ts` (9), `services/stock.test.ts` (5); e2e `v36.py`.
