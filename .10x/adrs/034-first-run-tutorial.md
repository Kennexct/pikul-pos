# ADR-034: First-run coach-mark tutorial (was: setup guide "Panduan mulai")

**Status:** Accepted — Kenny: "give wizard setup and tutorial (give preview first …, SaaS industry grade)"; preview `setup-wizard/` approved with "Build it" (2026-11-30). Practice sale: option A (real sale, voided at the end).
**Date:** 2026-11-30, revised 2026-12-01
**Feature:** setup-wizard (part 2)
**Author:** 10x-Team (PM + Architect + QA)

## Context
After ADR-033 a new merchant lands on an empty register. The old "Langkah awal" (ADR-009) was a six-item list behind a slim banner: no order, no "how", nothing on the screens it pointed to. Kenny asked for an industry-grade first-run: a short checklist, skippable and resumable, with contextual coach-marks, progress per store, offline.

## Revision (2026-12-01)
Kenny, with a screenshot of the coach-mark: "just use this format for first time access after sign up, no need kind of setup mission". So:
- **Removed**: welcome sheet, guide panel/sheet, progress strip on Kasir, "siap jualan" sheet, extras (PIN, staff, receipt, backup) and the step/progress model.
- **Kept**: coach-marks and the four tours, the practice-sale void, per-store memory on the device, data-derived facts.
- **First open of a new store** (owner, made on this device, no products, no sales; after the data notice): the tutorial starts by itself and runs the tours one after another (`useGuideStore.startTours`, `TourStep` chain via `then`); each tour opens its own page. A tour whose job is already done is skipped (`pendingTours`). "Lewati" stops the whole tutorial. Memory is just `{startedAt}` (the earlier `welcomedAt` counts), so it never starts by itself twice. The old global `checklistDismissed` key is no longer read.
- **Bantuan → "Tutorial"**: "Ulangi tutorial" replays all four, or one tour from the list.

**Pop-ups (v0.26.1, Kenny: "for pop up modal, its look like not highlighted during tutorial")**: when a step's target sits in an open pop-up (`[aria-modal]`), the whole pop-up is lit and the field gets a ring; the card goes beside the pop-up (right, left, above, else top) so it never covers the pop-up's buttons. If the pop-up is closed mid-step (backdrop, Escape, X) the tour steps back to the step that opens it (`reopenStep`, after 700 ms).

**Practice sale saves nothing (v0.26.1, Kenny: "make sure there is not tutorial data is been saved to the record sales")**: replaces option A. The tour stops at "Terima pembayaran": its tap on the confirm button is intercepted (`TourStep.blocksTap`, capture-phase click stopped), so no order, payment, receipt number, sync record or audit is ever written. The merchant's cart is set aside when the practice starts and put back when it ends (`hooks/usePracticeCart.ts`, events `practiceStarted`/`practiceEnded` from `useGuideStore`); the register's pop-ups close. `voidPracticeSale` is gone. The tour is still skipped once the store has a real sale.

The sections below are the original decision; where they differ, the revision wins.

## Decision
- **Four core steps**, in order: add first product → payment methods (QRIS image) → open register → practice sale. Extras, any time: owner PIN, staff, receipt, backup. Replaces the "Langkah awal" checklist (`lib/checklist.ts`, `useChecklist`, `components/Checklist/*` removed).
- **Ticks come from data** (`services/setupGuide.ts loadGuideFacts`): a live product; QRIS off or has an image; an `openingCash:<store>:*` meta row; a finished sale (paid, refunded or void). Same on every device for synced data; the register is per device (ADR-026).
- **Per-store memory on the device**: Dexie `meta` key `setupGuide:<storeId>` = `{welcomedAt, closedAt, celebratedAt}`. Never synced, never read on the sell path. The old `checklistDismissed` counts as closed.
- **Who and when**: owner only (`cashier.role === 'owner'`). Welcome sheet once, only for a store made on this device (`onboardedAt`) with no products and no sales, after the once-only data notice (ADR-020). Strip on Kasir while unfinished, after the welcome. "Siap jualan" sheet once when all four are done, only when no pop-up is open (never over a receipt). Bantuan → "Panduan mulai" card lists everything and can show the strip again.
- **Layout**: guide is a bottom sheet on phone, a right-docked panel on tablet (register stays usable).
- **Coach-marks** (`components/Guide/CoachMark.tsx`, tours in `lib/tours.ts`): a spotlight on a real control found by CSS selector (`data-tour` attributes or existing ids) and a card with "N dari M", Lewati, Lanjut. The scrim takes no taps; a step moves on when its target is tapped, when the next screen's selector appears (`doneWhen`), or on Lanjut. Missing target → the card sits at the bottom without a spotlight. Not persisted: an interrupted tour restarts from the guide.
- **Practice sale (option A)**: the tour runs a real sale; its last card offers "Batalkan transaksi latihan", which voids the newest paid order since the tour started through `voidOrder` (reason `other`, note "Latihan"), so it is a linked void with an audit event (ADR-002) and reports stay clean. "Simpan sebagai penjualan" keeps it.

## Alternatives Considered
| Alternative | Why not |
|---|---|
| Practice mode flag on orders (B) | Order schema change, filters in every report and sync; too much risk for a one-time tour |
| Ticks stored by click | Wrong after import, differs per device |
| A third-party tour library | Bundle size, styling outside the design system, offline PWA precache; our needs are a spotlight and a card |
| Blocking scrim | Taps would need forwarding; a non-blocking scrim never stops a sale |

## Consequences
- Older e2e flows skip the tutorial (`account.dismiss_welcome`: "Mengerti", then "Lewati", back to the register); v10 checks it starts on Produk and only once; v29 walks the whole chained tutorial on phone and tablet and replays a tour from Bantuan.
- Restyling a control that a tour targets must keep its `data-tour` attribute or id.
