# ADR-036: Price changes from the register ("Stok & harga")

**Status:** Accepted. Kenny: "sold out button > add new function for user can change product price (also lock this for owner only can use) > staff (pin required)". He confirmed that a change updates the menu price for every next sale, and that one owner PIN covers the sheet for 5 minutes ("1. yes … 3. yes"), then said "build" (2026-12-01).
**Date:** 2026-12-01
**Feature:** item-discount-promo
**Author:** 10x-Team (PM + Architect + Security)

## Context
The register's sold-out button opened a sheet for marking items sold out. Sellers change prices often (market prices, a quick promo), and going to Produk means leaving the register. Staff must not change prices without the owner.

## Decision
- The sold-out sheet becomes **"Stok & harga"** (`pages/POS/components/StockPriceSheet.tsx`) with two tabs: "Stok habis" (the old content, now `SoldOutList.tsx`) and "Ubah harga" (a searchable list of menu items with their price and promo).
- **Who may change prices**: `StoreRules.priceChangePermission` (absent means owner PIN). In Staf → Aturan, "Ubah harga menu dari Kasir" can be set to the same levels as the other rules. The owner (open or unlocked) changes prices directly. Staff see "Butuh PIN pemilik untuk mengubah harga." and the owner PIN prompt (`requestOwnerApproval`). One approval covers the sheet until it closes or `OWNER_UNLOCK_MS` (5 minutes) passes.
- **Edit** (`PriceEditSheet.tsx`): the normal price, per-mode or variant prices with a "Sekarang Rp…" hint, and the promo fields (`components/Promo/PromoFields.tsx`, shared with Produk). "Simpan harga" goes through `services/priceChange.ts changePrices`, which checks the permission again, saves with `saveProduct` (validation, normalisation, sync outbox) and writes a `product/price_change` audit row with before, after and `approvedById`.
- **Effect**: a change updates the menu price for the next sales. Lines already in the cart keep their price (toast "Harga baru berlaku untuk pesanan berikutnya"). Offline: everything is local Dexie, synced later like any product edit.

## Alternatives Considered
| Alternative | Why not |
|---|---|
| A one-off price override per cart line | Not what Kenny asked for. The item discount (ADR-035) covers one-off cases |
| Owner only, no PIN path for staff | Kenny wants staff to do it with the owner's PIN |
| PIN on every save | Slow when changing several prices. 5 minutes per sheet matches the owner unlock (ADR-004) |

## Consequences
- Every price change has an audit row, even an owner's own.
- `SoldOutSheet.tsx` is renamed to `SoldOutList.tsx` (content only). The register renders `StockPriceSheet`.
