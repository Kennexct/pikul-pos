# ADR-035: Per-item discounts and promo prices

**Status:** Accepted. Kenny approved the plan ("1. yes 2. yes 3. yes"), with feedback on the receipt ("Promo 15.000", no normal price), then said "build" (2026-12-01).
**Date:** 2026-12-01
**Feature:** item-discount-promo
**Author:** 10x-Team (PM + Architect + QA)

## Context
The register only had one discount for the whole order. Sellers asked for a discount on a single line ("member 10% on the bakso", "kerupuk free") and for a promo price on a menu item that the cashier sees right away. `OrderItem.discount` and `calculateTotals` already supported per-item discounts (applied before the order discount), and refunds and reports already used `lineTotal`. The UI did not expose any of it.

## Decision
- **Item discount on each cart line**: a % button per line opens the same `DiscountSheet` as the order discount, with scope `item` (`pages/POS/useDiscountSheets.tsx`). Quick buttons are 10, 20, 50% and "Gratis" (100%). Saved promos whose `scope` is `item` are listed. The cashier limit (`cashierMaxDiscountPct`) and the owner PIN override work exactly as for the order discount, and an override writes a `discount_override` audit row with `orderItemId` and `itemName`.
- **Lines with a discount never merge**: a tap on the tile adds to a line only when that line has no discount, the same unit price and the same `promoFrom`.
- **Promo price on the product**: `Product.promo = {price? | variantPrices?, startsOn?, endsOn?}` (business dates, both optional). Rules in `lib/promo.ts`: a promo applies when it is running today and is lower than the normal price. The saving (normal minus promo) is taken off every sales mode: markup modes add their markup to the promo price, and modes with their own price lose the same Rupiah amount. Products sync as JSON, so no server migration is needed.
- **What the cashier sees**: the tile and the cart line show the normal price struck through and the promo price in `danger-700` (`components/ui/PromoPrice.tsx`), and the tile gets a "Promo" tag. The cart summary shows "Hemat promo" and "Diskon item" rows.
- **Stored on the order**: `OrderItem.promoFrom` is the normal unit price (add-ons included) when `unitPrice` is a promo price. `unitPrice` stays what the customer pays, so totals, refunds and sync are unchanged.
- **Stacking**: an item discount applies on top of the promo price (Kenny: yes). The order discount comes after both.
- **Receipt** (`lib/receiptParts.ts`, shared by ReceiptView, receiptDoc and receiptText): a promo line prints as "1 × Promo Rp10.000". The normal price is never printed (Kenny). An item discount prints as its own sub line under the normal price. A saved promo is named `Promo "Grand Opening"` there and in the cart (Kenny, 2026-12-01); a manual discount keeps its own name ("Diskon 10%", "Gratis"). `receiptParts.discountLabel`. The totals show "Diskon item", the order discount by name, and "Anda hemat {0}" when anything was saved. The server receipt copy's line kinds are unchanged.
- **Where promos are managed**: Pengaturan → "Diskon & promo" (new tab) has the saved promos (item and order, on/off, edit, soft delete) and a list of menu items with a promo price. The promo price itself is set on the product (Produk → harga) or from the register's "Stok & harga" sheet (ADR-036).
- **Reports**: `ReportSummary` splits `itemDiscounts` and `orderDiscounts`, and `Report.promos` lists promo items with qty, revenue and saving. The card "Promo & diskon" shows only when there was one.

## Revision (2026-12-02)
Kenny: "for promo per item, i still want to show the normal price before discount, then the discount price given". So the receipt now prints every item at its normal price (add-ons included), then a "Promo -Rp…" line for a promo price, then the item discount line (a saved percent promo shows its percent: `Promo "Member" 10%`). "Anda hemat" includes promo savings. `receiptParts.itemDeductions`, `normalLineGross`. Where this differs from the receipt rule above, the revision wins. Also: the item discount sheet has no quick % buttons; "Pesanan" for saved promos is called "Total transaksi".

## Alternatives Considered
| Alternative | Why not |
|---|---|
| Promo as an automatic item discount | The receipt would show the normal price plus a discount line, which Kenny did not want, and the cashier limit would block it |
| Separate promo/campaign table with schedules and rules | More than needed for a street-food seller. A price with optional dates on the product covers it, and it works offline |
| Show the normal price on the receipt | Kenny: no. "Promo 15.000" is enough for the customer |

## Consequences
- `repriceItems` takes `(item) => LinePrice` (`{unitPrice, promoFrom?}`), so a mode change keeps the promo correct.
- Old orders have no `promoFrom`, so reports count no saving for them.
- e2e `v31.py` covers a promo on the tile, cart and receipt, an item discount that needs the owner PIN, saved promos and the report card on phone and tablet.
