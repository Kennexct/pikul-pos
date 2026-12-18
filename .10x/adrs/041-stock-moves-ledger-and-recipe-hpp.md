# ADR-041: Stock as an append-only move ledger, recipes on products, HPP by moving average

**Status:** Accepted — Kenny chose both ingredient recipes and product counts, auto Habis with a sell-when-out setting, moving average cost, owner-PIN rule for staff (2026-12-18)
**Date:** 2026-12-18
**Feature:** stock-foundation (part B, v0.33.0)
**Author:** 10x-Team (Architect + Staff Engineer + DBA)

## Context
Pikul tracks no quantities: only a manual `isSoldOut`. HPP is a typed `costPrice` copied to `OrderItem.unitCost` (ADR-007). Sync is last-write-wins per record (ADR-025), and selling must work offline. Several devices may sell the same item while offline.

## Decision
- New sync tables `stockItems` (definition only: name, kind `ingredient|product`, base unit `g|ml|pcs`, display unit, low level, link to product/variant) and `stockMoves` (append-only: ±qty in base units, kind, unit cost on incoming moves, integer Rupiah value, ref, reason, business date, device, actor). Dexie v8. Server keeps them in `sync_records`; no Neon migration.
- On hand and average cost are **derived** by replaying moves in `(createdAt, id)` order: incoming moves with a cost blend into the moving average; outgoing keep it; at on-hand ≤ 0 the next incoming cost resets it. Cached per device in `stockLevels` (not synced, not backed up), updated in the same transaction as each move and rebuilt after pull and restore.
- Recipes embedded on `Product.recipe`, `ProductVariant.recipe` (replaces the product's) and `VariantOption.recipe` (adds). A counted product = recipe of its own stock item × 1.
- `completeSale` writes `sale` moves in the order's transaction; `OrderItem.unitCost` = Σ(line qty × average), rounded, for recipe items. Void reverses all; refund reverses only when "Kembalikan ke stok" is ticked (default on for counted products, off for recipes).
- Habis by stock is derived (never written to `isSoldOut`). `StoreRules.sellWhenOutOfStock` (default on) and `StoreRules.stockPermission` (default owner PIN).
- Average cost per base unit keeps up to 4 decimals; every money total stays integer Rupiah. This is the stated exception to the integer rule.
- With the `stock` feature off (ADR-040): page locked, moves still written, Habis by stock not shown.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| `qty` field on the stock item | Simple reads | Last-write-wins loses concurrent offline sales | Wrong counts |
| Server-held stock | One truth | Offline selling breaks | Non-negotiable |
| Average cost stored on the item | Fast | Two devices adding stock overwrite each other | Derived replay converges |
| FIFO cost layers | Exact accounting | Complex; merchants don't think in layers | Kenny chose average |

## Consequences
### Positive
- Counts converge on every device; full history of who changed what; HPP follows real costs.
### Negative
- More records per sale (one per ingredient). Replay cost on large histories → cache + rebuild.
- Stock can go negative after offline sales; opname fixes it.
### Risks
- Rebuild time on old devices with years of moves → rebuild in chunks off the sell path; later, monthly snapshot moves if needed.

## Dependencies
ADR-007 (profit), ADR-011 (measured qty), ADR-012 (variants/add-ons), ADR-025 (sync), ADR-036 (permission rule pattern), ADR-040 (feature gate).
