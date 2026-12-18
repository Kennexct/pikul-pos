# SDE — stock foundation

## v0.32.0 Fitur per paket (2026-12-18)
- `src/lib/features.ts` (ids, labels, `featuresFromClaim`), `server/features.ts` (map check/read, `paidPlanId`, `enabledFeatures`, `featuresFor`).
- `server/auth.ts session()` signs `features` and returns them on `account`; `server/pass.ts` adds the claim only when given.
- `server/settings.ts`: GET adds `features`, `planFeatures`; POST `{ planFeatures }` replaces the map (audit `settings.plan_features`). No new route.
- `server/billing.ts overview`: `featurePlans` (plan names on sale per feature) for the app's locked page.
- App: `PassClaims.features`, `hooks/useFeature.ts`, `components/Access/FeatureLock.tsx` (first user: Stok page in v0.33.0).
- Admin: `src/admin/PlanFeatures.tsx` under the plan cards (read-only until Ubah).
- Deviation: the save goes through `POST /api/admin/settings` instead of a new `plan-features` route (ADR-040 text updated by this note).
- Tests: `server/features.test.ts` (5), `accessPass.test.ts` claim parsing. e2e `v35.py`.
