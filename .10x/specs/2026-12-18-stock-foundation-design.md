# Stock and HPP, with features per plan — design

**Date:** 2026-12-18 · **Status:** Draft for Kenny's review · **Base:** v0.31.1 · **Roadmap:** `2026-12-18-restaurant-and-inventory-roadmap.md` (sub-project 1)
**Kenny's answers:** track both ingredients with recipes and products that count themselves · at zero an item turns Habis automatically, with a store setting to allow or block selling Habis items · HPP by moving average cost · staff add stock and do opname with the owner PIN, as a rule like Ubah harga · every feature can be switched on or off per plan from the admin console · a store whose plan loses Stok sees the page locked, but sales keep counting stock.

Two releases, each with its own PR:

| Release | What | ADR |
|---|---|---|
| v0.32.0 | **Fitur per paket**: feature switches per plan in admin, carried in the access pass | ADR-040 |
| v0.33.0 | **Stok & HPP**: ingredients, product stock, recipes, stock moves, opname, auto Habis, HPP from stock | ADR-041 |

---

## Part A. Fitur per paket (v0.32.0)

### Problem
A plan's "features" today are only marketing lines on the landing page. The app knows the plan only as `trial` or `paid` (access pass JWT: `email, plan, until`). Kenny wants to decide per plan, at any time from admin, which app features a store gets.

### Design
- **Feature list in code** (`src/lib/features.ts`, mirrored in `server/features.ts`): `stock` now; `purchases`, `waste`, `splitBill`, `kitchen`, `kds`, `tableQr` are added when each one is built. Each has an Indonesian label and a one-line description.
- **Storage:** `app_settings` key `plan_features` = `{ "trial": ["stock"], "<planId>": ["stock", …] }`. No migration (the table exists). A plan or feature missing from the map counts as **on**, so a new feature never locks out current merchants by surprise.
- **Admin:** Paket harga → each plan card and the Trial card get a "Fitur aplikasi" group of switches (`Switch`). Saving writes the map and an admin audit row. Read-only admins see the switches disabled (ADR-024).
- **Which plan applies to an account:** trial → `trial`; paid → the `planId` of the payment that covers today (latest one if several); a manual grant with no plan → all features on.
- **Access pass:** the JWT gains `features: string[]`. The app already refreshes the pass on start, on reconnect and hourly, and keeps it for offline use, so a change in admin reaches each device within an hour or at the next reconnect. A pass without `features` (older app, older pass) counts as everything on.
- **App:** `useFeature('stock')` reads the pass. No pass (no-account / dev builds) → everything on.
- **Locked feature UI:** the page still shows in the menu with a small lock; opening it shows what the feature does, "Tersedia di paket …" (the plans that include it), and "Lihat paket" to Pengaturan → Langganan. Data is never hidden or deleted.

### Security note
The switch is enforced in the app, not the server: a merchant who tampers with their own device only unlocks screens over their own data. The pass is signed (ES256), so a forged `features` list fails verification like any other forged pass. Server-side checks are added later only for features that cost us money (table QR intake).

---

## Part B. Stok & HPP (v0.33.0)

### Approaches considered
| Approach | Verdict |
|---|---|
| **A. Append-only stock moves on the device, synced like sales; on-hand = sum of moves** | **Recommended.** Works offline, two devices never overwrite each other, every change has a who/when/why, matches the orders and refunds pattern. |
| B. A `qty` number on each stock item, updated at each sale | Rejected: sync is last-write-wins per record (ADR-025), so two devices selling offline lose each other's sales. |
| C. Server keeps the stock and the app asks it | Rejected: breaks "selling must work offline". |

### Data (Dexie v8; `stockItems` and `stockMoves` join `SYNC_TABLES`; the server stores them in `sync_records` like the others, so no Neon migration)
- **`stockItems`** (SyncMeta): `name`, `kind: 'ingredient' | 'product'`, `unit` (`g`, `ml` or `pcs` as the base), `displayUnit` (`kg`/`g`, `l`/`ml`, `pcs`), `minQty` (low-stock level, base units), `productId?` / `variantId?` for `kind = 'product'`, `isActive`. Definition only: no quantity and no cost on this record.
- **`stockMoves`** (append-only, never edited): `stockItemId`, `qty` (± base units, decimals allowed), `kind: 'initial' | 'in' | 'sale' | 'void' | 'refund' | 'opname'` (Pembelian adds `purchase`, Waste adds `waste`), `unitCost?` (Rupiah per base unit, set on moves that bring stock in), `value` (integer Rupiah = qty × cost at that moment), `refId?` (order / refund / opname id), `reason?`, `note`, `businessDate`, `deviceId`, `actorId`, `createdAt`.
- **Recipes** live on the product record (owner-edited, last-write-wins is fine): `Product.recipe?: RecipeLine[]`, `ProductVariant.recipe?` (replaces the product's recipe when set), `VariantOption.recipe?` (add-ons add their lines). `RecipeLine = { stockItemId, qty }` in base units. A product that counts itself gets the one line `{ its own stockItem, 1 }`, made for the owner by the form.
- **`stockLevels`** (device-only cache, not synced, not backed up): `stockItemId → { onHand, avgCost, value, updatedAt }`. Updated in the same transaction as each move; rebuilt from the moves after a pull or a restore. Keeps the Kasir and the Stok page fast when moves reach hundreds of thousands.
- **Money rule:** `avgCost` is kept per base unit with up to 4 decimals (Rp14.000/kg = Rp14/g, salt can be Rp0,8/g). Every money total (move `value`, `OrderItem.unitCost`, reports) is rounded to whole Rupiah. This is the one stated exception to "integer Rupiah", written into ADR-041.

### Rules (`src/lib/stock.ts`, pure and tested)
- **On hand** = sum of `qty` of all moves of the item. Can go below zero.
- **Moving average cost:** moves with a `unitCost` (initial, in, opname-up with a cost, later purchase) blend in: `avg = (onHand × avg + qty × cost) / (onHand + qty)`; when on hand is zero or below, `avg = cost`. Moves that take stock out keep the average. Moves are replayed in `createdAt` order, so every device reaches the same average after sync.
- **Sale** (in `completeSale`, same Dexie transaction as the order): for each item, recipe × qty (measured quantities work, 0,25 kg × recipe) → one `sale` move per ingredient. Open orders take nothing until they are paid.
- **HPP:** for an item with a recipe, `OrderItem.unitCost` = Σ(line qty × avgCost) at that moment, rounded; otherwise the typed `costPrice` as today. `lib/profit.ts` stays the only profit formula; it already uses `unitCost`.
- **Void:** reverse moves (`void`) for the whole order.
- **Refund:** the refund sheet gets "Kembalikan ke stok", on by default for products that count themselves and off for recipe items (cooked food rarely goes back). When on, `refund` moves add the stock back at the cost the sale used.
- **Habis by stock:** a product is Habis when its own stock is ≤ 0, or any ingredient of its recipe (or the chosen variant's) is ≤ 0. Derived on the device from `stockLevels`, not written to `isSoldOut`, so devices never fight over the flag. The manual "Habis" switch keeps working alongside it.
- **"Tetap bisa dijual saat habis"** (`StoreRules.sellWhenOutOfStock`, default on): on → the Habis tile can still be tapped, with "Stok habis, tetap jual?" once per item per cart; off → the tile is greyed and can't be added, as with a manual Habis.
- **Permission:** `StoreRules.stockPermission` (PermissionLevel, default owner PIN, same UI as `priceChangePermission`) covers Stok masuk, Opname and the starting stock. Recipes are edited in Produk (already owner-only).
- **Plan locked (Part A says `stock` is off):** the Stok page is locked, recipes stay as they are and sales keep writing moves, but Habis by stock is not shown (the merchant can't fix it).

### Screens
1. **Kelola → Stok** (new, next to Produk and Pelanggan): search, filter chips (Semua · Bahan · Produk · Menipis · Habis), each row = name, on hand in its display unit, value, a "Menipis" or "Habis" badge. Top: total stock value and how many items are low. Buttons: "Tambah bahan", "Stok masuk", "Opname".
2. **Stock item detail:** on hand, average cost, value, low level, which menu items use it, move history (date, kind, ±qty, who).
3. **Stok masuk** (until Pembelian exists): item, qty with unit, total price paid → unit cost; adds an `in` move. Owner PIN for staff by the rule.
4. **Opname:** list of all (or filtered) items with the expected quantity; type the counted quantity; differences shown in qty and Rupiah; reason (Hitung ulang, Hilang, Rusak, Lainnya); save writes one `opname` move per changed item plus one audit event.
5. **Product form → "Stok & resep"** section: Tidak dilacak · Hitung produk ini (starting stock, low level) · Pakai resep (lines: ingredient picker, qty + unit; "+ Bahan baru" inline). Shows live "HPP per porsi Rp4.350 · margin 71%". Variants and add-ons get their own recipe from their row.
6. **Kasir:** Habis tiles from stock show "Habis" like today; items at or under the low level show "Sisa 3". Cart warns once when a line would take stock below zero (with the setting on).
7. **Laporan:** HPP card notes "dari stok" when recipes are used; new "Nilai stok" card (value now, low items); opname differences in Rupiah for the period.
8. **Pengaturan → Aturan kasir:** "Tetap bisa dijual saat habis"; Staf → Aturan: "Ubah stok" permission.
9. **Admin → Paket harga:** "Fitur aplikasi" switches per plan (Part A).

### Also touched
- Backup file (ADR-008) includes `stockItems` and `stockMoves`; restore rebuilds `stockLevels`.
- Sync: the two new tables in `SYNC_TABLES` and the server's allowed list; moves are never updated after creation (server keeps the first copy).
- CSV export of stock and moves (Laporan → Ekspor).
- Help articles (id + en) and a short coach-mark tour for the Stok page; i18n keys in `en.ts`.
- `design-system/MEMORY.md` usage table (new page), `ds:check`.

### Edge cases
- Two devices offline both sell the last 2 bottles → both sales go through, stock shows −2 after sync, red; opname fixes it.
- An ingredient used in recipes can't be deleted, only archived; the form lists the menu items using it.
- Changing a recipe changes HPP only for later sales (past orders keep their `unitCost`).
- Measured products (kg) multiply the recipe by the decimal quantity.
- A device that pulls many moves rebuilds levels in the background; the Kasir uses the cache it has meanwhile.
- Business date of a move = the order's business date (sales) or the store day when it was recorded (others).

### Testing
- Unit: `lib/stock.ts` (sum, moving average replay, recipe cost with variants and add-ons, measured qty, Habis rules, rounding), `lib/features.ts`, server pass `features`, admin save.
- Service: sale + void + refund write the right moves in one transaction; opname; rebuild of `stockLevels` after pull and restore.
- e2e on phone and tablet: v35 (admin switches feature off → app page locked → on again), v36 (recipe product sold until Habis, setting off blocks the sale, opname brings it back, Laporan HPP).
- Checks: typecheck, i18n:check, ds:check, test, build, build:vercel.

### Out of scope here (next sub-projects)
Pembelian and suppliers, waste, purchase units (buy per karung, use per gram), stock per outlet, batch / expiry dates, a stock warning push.
