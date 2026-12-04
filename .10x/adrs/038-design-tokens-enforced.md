# ADR-038: Type scale, icon sizes, one date helper and a generated colour mirror, enforced in CI

**Status:** Accepted
**Date:** 2026-12-03
**Feature:** design-consistency (audit: Claude Doc "Pikul design consistency audit", 2026-12-03)
**Author:** 10x-Team (Staff Engineer + Senior Engineer)

## Context
The colour tokens held everywhere in `src/`, but the values that never became tokens had drifted: 19 inline font sizes (some under 12px, page titles at 20/22/24px), 18 icon sizes, about 25 date formats (a few ignoring the language switch), hand-written text buttons (four under 44px), one `window.confirm`, one reversed sheet footer, and hex values copied by hand into the toaster, chart, PDF, receipt image and banner canvas (the receipt image with its own greens and greys). Kenny chose "quick wins plus tokens" on 2026-12-03.

## Decision
1. **Type scale tokens** in `@theme` (`--text-caption` 12 … `--text-display-lg` 36, `--text-receipt` 12.5). Every `text-[Npx]` was rewritten to a name; 10/11/11.5px became 12, 26→24, 28/32→30, page `h1`s are all `text-page` (22). Tokens set only font size, so line height still comes from the element or `leading-*`, as before.
2. **Icon sizes** limited to 14, 16, 18, 20, 22, 28 (logos excepted). Literals stay in JSX; the check enforces the set (no constants import in 80 files).
3. **`src/lib/dates.ts`** is the only place that formats a date for people: `fmtDate`, `fmtDateLong`, `fmtDateTime`, `fmtTime` (moments, optional time zone) and `fmtDay`, `fmtDayLong`, `fmtDayFull`, `fmtMonth` (calendar days in UTC). Machine formats (`export/columns.ts`, `reports.ts`, `businessDate.ts`) keep their fixed-locale formatters. The closing summary now spells the month in full ("Kamis, 19 November 2026").
4. **`src/lib/tokens.ts`** (`COLOR`, `rgbOf`) is generated from `index.css` by `scripts/ds-map.mjs`; canvas, jsPDF, recharts and toaster code import it. The receipt image now uses the app's ink, muted, line-strong and danger colours.
5. **Shared pieces:** `btnLink` (44px text action), `textLink` (link in a sentence), `ConfirmSheet` (Batal left, action right; replaces `window.confirm`).
6. **Enforcement:** `npm run ds:check` (`ds-map --check`) runs in CI and fails on a stale map or `tokens.ts`, `text-[Npx]`, an icon size outside the set, an own `Intl.DateTimeFormat` / `toLocaleDateString` outside the allowed files, `window.confirm/alert`, or `h-6`…`h-10` on a button.

## Alternatives Considered
| Alternative | Why not |
|---|---|
| Keep `text-[Npx]` and document the allowed sizes | Nothing stops the next feature adding a 20th size |
| `ICON` constants imported everywhere | Large churn for the same result the check gives |
| Read colours with `getComputedStyle` at runtime | Not available in workers / PDF generation, and costs a layout read |
| Landing page in this change | Separate surface with its own build; Kenny picked the app first. The admin plan preview keeps the landing's pill badge until then |

## Consequences
- 618 class names and 43 icon sizes changed; screens differ by at most a few pixels (v33 before/after shots), except the deliberate ones: sub-12px text to 12, page titles to 22, the payment total 32→30, the Kas "Ubah" target to 44px.
- A token change now reaches canvas/PDF/chart output after `node scripts/ds-map.mjs`.
- New code that adds an off-scale size, icon size, date format or small button fails CI with the file and line.
