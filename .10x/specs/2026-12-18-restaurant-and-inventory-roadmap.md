# Restaurant and inventory roadmap — research and plan

**Date:** 2026-12-18 · **Status:** Draft for Kenny (Phase 0, decomposition) · **Base:** v0.31.1 (`main` 7be2382) · **Next ADR:** 040

Kenny asked to research and plan seven features: send to kitchen, kitchen display, table order by QR, waste, stock and COGS, Pembelian (purchases), and split bill. They are too big for one spec, so this document splits them into sub-projects, puts them in order, and lists the decisions each one needs. Each sub-project then gets its own brainstorm → spec → ADR → plan → build → QA/security cycle.

## 1. What Pikul already has

| Area | Today (v0.31.1) | Gap for the new features |
|---|---|---|
| Unpaid orders | "Simpan pesanan" with a free-text label (table number or name), resumed from Pesanan terbuka | No table list, no "sent to kitchen" state per item, no rounds |
| Cost / HPP | Optional `costPrice` per product and variant, copied onto each sold item as `unitCost`; `lib/profit.ts` is the only profit formula | Cost is typed by hand; no ingredients, recipes or average cost |
| Stock | Only an `isSoldOut` flag per product/variant | No quantities, no movements |
| Purchases | Expenses with category "Bahan baku"; in cost mode they are not subtracted again | No supplier, no items received, no link to stock or cost |
| Payment | One payment per order (`completeSale`: "split payment is planned for v1.1") | No split by amount or by item |
| Devices | Sync through Neon every 15 s, last write wins per record (ADR-025), one store per account | No live push; per-record last-write-wins cannot hold a shared counter |
| Printing | Receipt shared as link, image, WhatsApp, email | No printer, no kitchen ticket |
| Public surface | Receipt link `/r/<token>` (read-only) | Nothing a customer can write to |

## 2. What the market does (Indonesia)

- **Moka (GoTo), Majoo, ESB, Pawoon, Qasir, Olsera** all sell these as an F&B bundle: tables, kitchen ticket print or KDS, QR self-order, split bill, and an inventory module with ingredients, recipes, purchase orders, stock opname and waste.
- **QR self-order** (Moka Order, ESB Order, Accurate POS QR Self Order): a QR per table opens a web menu, no app install; the order lands at the cashier or kitchen; pay at the cashier or by QRIS online. Most let the cashier confirm first to stop prank orders.
- **Kitchen**: small outlets print a kitchen ticket (Bluetooth/LAN thermal printer); larger ones use a KDS tablet with per-item "done" and timers.
- **Inventory**: ingredients (bahan baku) with a unit, recipes per menu item, stock deducted at sale, purchases update the average cost, waste and opname record differences. Majoo and ESB put this in higher plans.
- **Split bill**: split evenly, by amount, or by item into separate receipts.

Sources: [Moka Order](https://mokapos.com/en/moka-order), [ESB Order](https://www.esb.id/en/solusi/produk/order), [ESB split bill](https://www.esb.id/en/inspirasi/esb-split-bill-etika-tips-restoran), [Accurate QR Self Order](https://accurate.id/pos/fitur/qr-self-order/), [Majoo inventori](https://majoo.id/aplikasi-inventori), [Majoo F&B](https://majoo.id/prime/fnb), [klikit on QR ordering in Indonesia](https://klikit.io/en/learn/restaurant-qr-ordering-indonesia).

## 3. The two hard problems

**A. Shared quantities under last-write-wins.** If stock were a number on the product record, two devices selling offline would each write their own total and one sale would vanish. Stock must be an **append-only movement ledger** (sale, refund, purchase, waste, adjustment/opname), with the on-hand number derived by summing. This matches the existing rule that orders are append-only and voids/refunds are linked records. Movements are new records, so sync never overwrites them.

**B. Live hand-off between devices.** Kitchen display and table QR need an order to reach another screen in seconds. Today's pull runs every 15 s with a 3 s settle window. Options: (1) faster polling (3–5 s) only while a kitchen or "pesanan masuk" screen is open; (2) a push channel (Neon realtime or a hosted websocket); (3) same-device only. Recommendation: (1) first, no new infrastructure; selling still never waits for the network. A kitchen that is offline keeps working from what it already has, and the cashier can always print or show the ticket on the same device.

## 4. Sub-projects, in recommended order

| # | Sub-project | Features covered | Size | Works offline? | Needs server change? | Depends on |
|---|---|---|---|---|---|---|
| 1 | **Stock foundation** | Stock, COGS (HPP from stock), opname | L | Yes | No (new sync tables) | — |
| 2 | **Pembelian** | Purchases, suppliers, average cost | M | Yes | No | 1 |
| 3 | **Waste** | Waste with reason, valued at cost, in Laporan | S | Yes | No | 1 |
| 4 | **Split bill** | Split evenly, by amount, by item; several payments | S–M | Yes | No | — |
| 5 | **Kitchen tickets** | Tables, send to kitchen, rounds, printed/shown ticket | M | Yes (same device) | No | — |
| 6 | **Kitchen display (KDS)** | Kitchen screen, item status, timers | M | Partly (needs sync) | Faster pull only | 5 |
| 7 | **Table QR order** | QR per table, web menu, incoming orders | L | Customer side needs internet | Yes: public menu + order intake | 5, 6 |

Why this order: the inventory trio shares one data model (the ledger) and is fully offline, so it carries the least risk and is what most UMKM ask for. Split bill is independent and can slot in anywhere (it is the quickest win). The kitchen chain must go 5 → 6 → 7, and QR order is last because it opens the first public write surface into a store, which needs the most security work.

### 1. Stock foundation (stock + COGS)
- New sync tables: `stockItems` (ingredient or "the product itself": name, unit, low-stock level, average cost) and `stockMoves` (append-only: item, qty ±, kind, cost, ref to order/purchase/waste, business date).
- Product option "Lacak stok": either the product counts itself (bottled drinks, kerupuk) or a **recipe** lists ingredients per unit (and per variant / add-on).
- At sale: one `stockMoves` row per ingredient, written in the same Dexie transaction as the order. Refund writes the reverse. Never blocks a sale: stock may go negative (shown red), with an optional "habis = sold out" rule.
- COGS: when a product tracks stock, `unitCost` comes from recipe × average cost at sale time, otherwise the manual cost price as now. `lib/profit.ts` stays the one formula.
- Stock page: on hand, low-stock list, movement history, stock opname (count → adjustment move with the difference).
- Decisions for Kenny: recipes in v1 or product-level stock only? Opname in v1? Paid plan only?

### 2. Pembelian
- `suppliers` and `purchases` (date, supplier, lines of stock item × qty × price, paid from drawer / transfer / unpaid). Saving writes stock-in moves and updates the moving average cost.
- Paid from the drawer → shows in Kas like an expense. Not counted again as an expense in profit (the existing cost-mode rule).
- Later: purchase order before receiving, supplier debt list.

### 3. Waste
- "Catat waste" on the Stock page: item, qty, reason (basi, tumpah, rusak, salah buat, lainnya), note. Writes a stock-out move valued at average cost; owner or PIN-approved staff, audit event.
- Laporan: waste value per period and top wasted items; profit shows waste as its own line.

### 4. Split bill
- Payment sheet gains "Bagi tagihan": **rata** (N people), **nominal** (any amounts, mixed methods), **per item** (pick items per person).
- Data: an order keeps several `payments` (the type already allows it). Per item: either one order with payments tagged to items, or child orders linked to the parent. Recommendation: one order, several payments, each with an optional item list, so reports and refunds stay one record; each payer can get their own receipt.
- Cash drawer, reports by method and refunds must handle several payments per order.

### 5. Kitchen tickets
- Tables (`tables`: name, area, sort) replace the free-text label when the store turns on "Mode meja"; the free label stays for warung style.
- "Kirim ke dapur" on an open order: items get `sentAt` and a round number; adding items later sends a new round only. Ticket: big text, table, time, items, notes, no prices.
- Output: show/share on screen now; printing through Web Bluetooth ESC/POS (Android Chrome) is a separate decision because iOS Safari has no Web Bluetooth.
- Kitchen stations (bar vs kitchen) by category: optional, later.

### 6. Kitchen display (KDS)
- A "Dapur" device role: signs in with a kitchen PIN, shows only the ticket queue (no prices, no cash).
- Ticket card: table, age timer (amber/red), items with tap to mark done, "Selesai" for the round; status syncs back so the cashier sees "siap".
- Pull every 3–5 s while the screen is open; a ticket keeps its state locally if offline.
- Kitchen status is written as separate small records (not by editing the order), so two devices never fight over the order record.

### 7. Table QR order
- Owner prints one QR per table from Settings (link with a signed table token).
- Customer: web menu at `/m/<store>/<table>` (no sign-in), built from a menu snapshot the owner's device publishes; cart, note, name; sends the order.
- Server: public `POST` intake with rate limits per IP and per table (reuse `takeRate`, ADR-039), size limits, price check against the published menu. Order lands in "Pesanan masuk" on the cashier device; the cashier accepts (then it joins the table's open order and goes to the kitchen) or rejects.
- Payment v1: at the cashier. Pay-online by QRIS (Midtrans) is a later step.
- Security review is mandatory: spam, fake tables, price tampering, personal data.

## 5. Questions to settle, one per sub-project brainstorm
1. Which sub-project first (recommended: 1 Stock foundation, or 4 Split bill as a quick win).
2. Stock: recipes in v1, or product-level counts only?
3. Kitchen: is printing to a thermal printer a must for v1?
4. QR order: cashier must accept every order, or straight to the kitchen?
5. Plans: are these paid-only features, or a new higher plan (today plans are only trial and paid)?

## 6. ADRs expected
- ADR-040 Stock movement ledger and recipe-based COGS
- ADR-041 Several payments per order (split bill)
- ADR-042 Tables, kitchen rounds and kitchen status records
- ADR-043 Faster pull for kitchen screens
- ADR-044 Public table ordering intake
