# Design system memory (AI quick map)

Read this instead of scanning the codebase. Full rules: `MASTER.md`. Drawn version: `design-system/structure.html` (published as https://claude.ai/artifact/TAEZTSogrr8rWokGNPFkSL).
Last mapped 2026-12-03 (v0.30.0: type scale, icon sizes, `lib/dates.ts`, `lib/tokens.ts`, `btnLink`, `ConfirmSheet`). Run `node scripts/ds-map.mjs` when you change a shared piece; `--check` runs in CI.

## The chain (change flows top to bottom)

```
MASTER.md (rules)
  └─ src/index.css  @theme tokens: --color-* --text-* --radius-* --shadow-* --ease-*, @utility num / animate-*
       └─ src/lib/tokens.ts            generated hex mirror (COLOR, rgbOf) for canvas / jsPDF / chart / toaster
       └─ src/components/ui/styles.ts  class strings (btn*, btnLink, textLink, inputBase, card, option(), badge*, receiptRule ...)
       └─ src/components/ui/*.tsx       Sheet, ConfirmSheet, Tabs, SegmentedControl, Switch, EmptyState, SearchInput ...
       └─ src/components/Layout/*       AppShell, GroupNav (rail / tab bar / SubNavList / SubNavTabs), PageHeader, SidePanel
       └─ src/components/Brand/Logo.tsx the only user of kunyit + santan
            └─ src/pages/<Area>/*  and  src/admin/* (admin adds ui.tsx: PanelHead, Section, StatusChip, LoadError, ShareBars)
```

`landing/index.dc.html` + `src/landing/live.ts` do NOT use the tokens (inline hex). See Drift.

## Where to edit for a given ask

| Ask | Edit | Also touch |
| --- | --- | --- |
| Change a color | `src/index.css` `--color-*`, then `node scripts/ds-map.mjs` (regenerates `lib/tokens.ts`, which the toaster, chart, PDF, receipt image and banner format import) | still by hand: `landing/index.dc.html`, `src/landing/live.ts`; MASTER.md color table |
| Button look | `styles.ts` `btnBase` / `btn*` (`btnTile` icon-over-label for receipt actions, `btnSecondarySm` / `btnDangerSm` 44px, `btnLink` text action 44px, `textLink` in a sentence) | used in 12 areas, check POS + Cash |
| Input look | `styles.ts` `inputBase`, `labelBase`, `helperText` | `RupiahInput`, `NumberInput`, `SearchInput`, `Select` have their own markup |
| Card / border / shadow | `styles.ts` `card`; tokens `--shadow-*` | MASTER principle 2: only sheets, toasts, cart bar float |
| Confirm (delete, void) | `components/ui/ConfirmSheet.tsx` (Batal left, action right) | never `window.confirm` (check fails) |
| Pop-up / modal | `components/ui/Sheet.tsx` (`isWide` 2xl, `isLarge` almost full screen for the product form) + keyframes in `index.css` | 15 areas use Sheet; motion table in MASTER.md |
| Radius | `--radius-sm/md/lg/xl` in `index.css` | no `rounded-full` except avatars, count badges, switches |
| Typography | font `--font-sans`, sizes `--text-*` in `index.css` (`text-caption` 12 … `text-display-lg` 36, `text-receipt`) | weights max 600 (logo excepted); `text-[Npx]` fails the check |
| Date / time on screen | `src/lib/dates.ts` (`fmtDate`, `fmtDateLong`, `fmtDateTime`, `fmtTime`, `fmtDay*`, `fmtMonth`) | own `Intl.DateTimeFormat` fails the check (machine formats in `export/columns.ts`, `reports.ts`, `businessDate.ts` excepted) |
| Icon size | `size={14 16 18 20 22 28}` only (logos excepted) | other sizes fail the check |
| Navigation / menu | `components/Layout/navItems.ts` (groups), `GroupNav.tsx` (rail, tab bar, sub-menus) | MASTER.md Layout section |
| Page header | `components/Layout/PageHeader.tsx` (uses `pageTitle`, `NARROW_COLUMN`) | |
| Settings form layout | `fieldGrid` + `pages/Settings/SettingsSection.tsx` (`@container/card`) | |
| Selectable choice | `option(isSelected)` (alias `chip`) | |
| Money total | add `receiptRule` + `border-t` above it; amounts get `num` | only cart, Pembayaran, Kas, receipt |
| 404 / crash / maintenance page | `components/ui/SystemScreen.tsx` (+ `System/CrashScreen`, `System/ErrorBoundary`, `pages/System/NotFoundPage`) | static twins `404.html`, `maintenance.html` (same classes by hand), `server/receiptHtml.ts` `missingReceiptPage` (inline hex) |
| First-run tutorial / coach-marks | `components/Guide/*` (`GuideHost` in AppShell, `CoachMark`, `GuideCard` in Bantuan); rules in `lib/setupGuide.ts`, tours in `lib/tours.ts` | tour targets are `data-tour="…"` attributes or ids on real controls; keep them when restyling those controls |
| Promo price (struck normal + red promo) | `components/ui/PromoPrice.tsx` (`danger-700` for the promo, muted strike for the normal) | used on Kasir tiles and cart lines; the receipt prints the normal price plus a "Promo -Rp…" line (`lib/receiptParts.ts`) |
| Price change form (Kasir → Stok & harga → Ubah harga) | `pages/POS/components/PriceEditSheet.tsx`, `VariantPriceRow` (name left, price right), `PriceHint` ("Sebelumnya … naik/turun …" or red error); rules in `lib/priceDraft.ts` | `RupiahInput` `isInvalid` + `describedBy` (red border, aria-invalid); `PromoDates` quick periods when given `today` |
| Lock settings fields until "Ubah" | `pages/Settings/EditLock.tsx` (`EditButton`, `LockedFields` fieldset); `SettingsSection` `action` slot; `inputBase` has `disabled:` grey styles | store profile/receipt/tax, cashier rules, payment reference, sales-mode price rule |
| Logo | `components/Brand/Logo.tsx` (`Logo`, `LogoMark`, `Wordmark`) | icons in `public/` come from the brand kit only |

## Tokens (names only; values in index.css)

- Brand: `brand-50 100 200 300 500 600 700 800 900`. Primary = 600, active text = 700.
- Neutrals: `canvas` (app bg), `surface` (cards), `subtle` (wells), `line`, `line-strong`, `line-input`, `ink`, `ink-soft`, `muted` (smallest text color), `faint` (icons only).
- Status: `danger-50 200 600 700`, `warn-50 200 700`. Logo only: `kunyit`, `santan`.
- Type: `caption 12`, `meta 13`, `body-sm 14`, `body 15`, `heading 16`, `title 17`, `lead 18`, `amount 20`, `page 22`, `amount-lg 24`, `display 30`, `display-lg 36`, `receipt 12.5`.
- Radius `sm 6`, `md 8`, `lg 10`, `xl 14`. Shadows `xs`, `pop`, `bar`. Eases `out-quart`, `in-quart`.
- Utilities: `num` (tabular money), `animate-sheet`, `animate-fade`, `animate-sheet-in/out`, `animate-dialog-*`, `scroll-x`.

## Usage (which areas import each shared piece)

Generated by `node scripts/ds-map.mjs` (do not edit between the markers). Areas are the 14 screen areas: Kasir, Riwayat, Kas, Pesanan, Produk, Pelanggan, Laporan, Pengaturan, Masuk, Onboarding, Bantuan, Akun, shared pop-ups, Admin.

<!-- ds-map:usage -->
| Group | Piece and number of areas using it |
| --- | --- |
| Buttons | `btnPrimary` 13, `btnSecondary` 13, `btnGhost` 9, `btnDangerSolid` 6, `btnIcon` 6, `btnDanger` 5, `btnLink` 4, `textLink` 3 |
| Inputs and choices | `labelBase` 11, `inputBase` 10, `option()` 9, `helperText` 8, `Switch` 7, `RupiahInput` 6, `SearchInput` 6, `SegmentedControl` 6, `NumberInput` 3, `DateRangeControl` 3, `fieldGrid` 1, `Select` 1 |
| Pages, cards and pop-ups | `card` 13, `Sheet` 11, `EmptyState` 10, `PageHeader` 9, `sectionTitle` 8, `LoadingScreen` 8, `Tabs` 6, `ConfirmSheet` 1, `SidePanel` 1, `SettingsSection` 1 |
| Status and money | `badgeNeutral` 4, `badgeWarn` 4, `badgeBrand` 4, `StatTile` 3, `StatusBadge` 2, `receiptRule` 2, `ProductThumb` 2, `PromoPrice` 2 |
| Brand | `Logo` 4, `LogoMark` 1 |
<!-- /ds-map:usage -->

## Drift (known gaps against MASTER.md)

Generated by the same script: hex colours typed outside `index.css` and `lib/tokens.ts`, plus doc checks. Rule breaks (type size, icon size, own date format, window.confirm, buttons under 44px) are printed and fail `--check` instead of being listed here. Landing also uses weights 700/800 and a pill eyebrow tag (not detected by the script).

<!-- ds-map:drift -->
- **Wrong colours:** `src/landing/live.ts` (from L53). 8 of 9 colours match no token.
- **Wrong colours:** `landing/index.dc.html` (from L12). 11 of 14 colours match no token.
<!-- /ds-map:drift -->

## Hard rules (short form)

Semantic tokens only in JSX (no `slate-*`, `orange-*`, hex); type-scale names, no `text-[Npx]`. Touch targets 44px, primary 48px (the check flags `h-6`…`h-10` on buttons). Weights ≤ 600. No uppercase tracked labels, no pills, no gradients, no emoji, no looping motion, one accent. lucide-react icons, stroke 1.75. Interface text via `t('Indonesian', ...)` + `src/i18n/en.ts`. Files under 400 lines.

## Refresh the graph

```
pip install graphifyy && graphify update src   # re-extract code into graphify-out/ (no LLM)
graphify query "what uses Sheet"               # answers from graphify-out/graph.json
node scripts/ds-map.mjs                        # rebuild structure.html data + the two tables above
node scripts/ds-map.mjs --check                # exit 1 when they are out of date or a rule breaks (CI)
```
`graphify-out/` is git-ignored; the last full graph (1,950 nodes, 73 communities) is in the project files under `design-system-graph/`.
