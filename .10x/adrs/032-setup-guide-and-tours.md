# ADR-032: Setup guide ("Panduan mulai") and coach-mark tours

**Status:** Accepted — Kenny: "give wizard setup and tutorial (give preview first …, SaaS industry grade)"; preview `setup-wizard/` approved with "Build it" (2026-11-30). Practice sale: option A (real sale, voided at the end).
**Date:** 2026-11-30
**Feature:** setup-wizard (part 2)
**Author:** 10x-Team (PM + Architect + QA)

## Context
After ADR-031 a new merchant lands on an empty register. The old "Langkah awal" (ADR-009) was a six-item list behind a slim banner: no order, no "how", nothing on the screens it pointed to. Kenny asked for an industry-grade first-run: a short checklist, skippable and resumable, with contextual coach-marks, progress per store, offline.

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
- Older e2e flows close the welcome (`account.dismiss_welcome`, called by `wait_register`); v10 checks the new strip and card; v29 walks the whole guide on phone and tablet.
- Restyling a control that a tour targets must keep its `data-tour` attribute or id.
