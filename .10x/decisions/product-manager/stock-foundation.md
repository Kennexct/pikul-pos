# PM — stock foundation and features per plan (2026-12-18)
Spec: `.10x/specs/2026-12-18-stock-foundation-design.md`. Kenny's answers are listed at its top.

## User stories
- As Kenny, I switch each app feature on or off per plan (Trial and each paid plan) in Paket harga, and merchants see the change within an hour.
- As a merchant whose plan lacks a feature, I see what it does and which plans include it; my data is never removed.
- As an owner, I list ingredients and products that count themselves, see what is on hand, its value and what is running low.
- As an owner, I give a menu item, variant or add-on a recipe and see the HPP per portion and margin while I type.
- As a cashier, items whose stock ran out show Habis; with "Tetap bisa dijual saat habis" off I can't sell them.
- As staff with the owner PIN (or freely, if the owner allows), I record stock in and do an opname.
- As an owner, Laporan HPP comes from my recipes and average costs, and I see stock value.

## Success criteria
- A sale with a recipe writes moves in the same transaction; on-hand is right on every device after sync.
- HPP in Laporan equals Σ recipe × average cost at sale time, rounded per item.
- Switching `stock` off for a plan locks the Stok page after the next pass refresh, while sales still write moves.

## Out of scope
Pembelian, suppliers, waste, purchase units, multi-outlet, expiry dates.
