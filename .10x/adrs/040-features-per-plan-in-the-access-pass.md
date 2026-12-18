# ADR-040: App features switched per plan in the console, carried in the access pass

**Status:** Accepted — Kenny: "every feature can be decided to fit with which plan from admin" (2026-12-18)
**Date:** 2026-12-18
**Feature:** stock-foundation (part A, v0.32.0)
**Author:** 10x-Team (Architect + Staff Engineer + Security)

## Context
Plans (ADR-014) have marketing feature lines only. The app knows `trial` or `paid` from the signed access pass (ADR-013), which it keeps for offline use and refreshes on start, on reconnect and hourly. Kenny wants to decide per plan, at any time, which app features (stock first; later purchases, waste, split bill, kitchen, table QR) a store gets.

## Decision
- One feature catalogue in code: `src/lib/features.ts` (ids, labels, descriptions), mirrored by `server/features.ts` (ids only). A feature joins the catalogue when it ships.
- Setting `app_settings.plan_features` = `{ [planKey]: { [featureId]: boolean } }`, plan keys `trial` and each `PlanDef.id`. Anything missing counts as **on**.
- Plan of an account: trial → `trial`; paid → `planId` of the newest uncancelled payment covering now (else the newest uncancelled payment); no plan id (manual grant) → all on.
- The pass gains `features: string[]` (ids that are on). A pass without the claim (older server or pass) counts as all on. No pass (no-account builds) = all on.
- Console: Paket harga shows "Fitur aplikasi" switches on the Trial card and each plan card; `POST /api/admin/plan-features` saves one plan's map with an admin audit row. Read-only admins can't save (existing `requireAdmin` editor check).
- App: `useFeature(id)`; a locked page shows the feature, the plans that include it (from the public catalogue already loaded for Langganan) and "Lihat paket". Menus keep the page with a lock. Data is never hidden or removed.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Fixed tiers in code (`paid` gets everything) | Simplest | Every pricing change is a release | Kenny wants to change it any time |
| App fetches the feature map online | Instant changes | Fails offline; a store could lose a page mid-shift | Pass already works offline |
| Server refuses sync of locked tables | Hard enforcement | Breaks "keep counting" and offline-first; data is the merchant's own | Only a cost-bearing feature (table QR) needs server checks |

## Consequences
### Positive
- Pricing experiments without a release; every later feature has one gate to use.
### Negative
- Changes reach devices only at the next pass refresh (≤ 1 h online). Offline devices keep the last pass.
- Enforcement is client-side: a tampered device can unlock screens over its own data. Accepted.
### Risks
- A broken map locking everyone out → missing/invalid entries mean on; the save endpoint validates ids and booleans.

## Dependencies
ADR-013 (pass), ADR-014 (plans), ADR-024 (read-only admins), ADR-030 (`app_settings`). Constrains ADR-041 and every later roadmap feature.
