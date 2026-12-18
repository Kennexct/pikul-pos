# QA + security review — v0.32.0 features per plan (2026-12-18)
QA: all checks pass (typecheck, i18n, ds, 412 tests, build:vercel); e2e v35 phone + tablet, no errors. See `decisions/qa/stock-foundation.md`.
Security: admin-only, validated, audited write; signed pass; client-side gating accepted in ADR-040. No findings. See `decisions/security/stock-foundation.md`.
Release readiness: no migration, no new env var. Deploy = normal Vercel deploy; existing passes keep working (missing claim = all on).
