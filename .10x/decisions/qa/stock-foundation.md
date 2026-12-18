# QA — stock foundation

## v0.32.0 (2026-12-18)
- typecheck, i18n:check (0 missing/unused), ds:check, 412 unit tests, build:vercel: pass.
- e2e `v35.py` phone + tablet against the Vercel output: admin off → persists → trial pass has `features: []` → admin on → merchant reload gets `['stock']`. ERRORS: none.
- Edge cases covered by unit tests: broken stored map = all on, unknown ids rejected on save and ignored in the pass, cancelled payments ignored, manual grant without plan = all on, settings read failure never blocks sign-in.
