# QA — stock foundation

## v0.32.0 (2026-12-18)
- typecheck, i18n:check (0 missing/unused), ds:check, 412 unit tests, build:vercel: pass.
- e2e `v35.py` phone + tablet against the Vercel output: admin off → persists → trial pass has `features: []` → admin on → merchant reload gets `['stock']`. ERRORS: none.
- Edge cases covered by unit tests: broken stored map = all on, unknown ids rejected on save and ignored in the pass, cancelled payments ignored, manual grant without plan = all on, settings read failure never blocks sign-in.

## v0.33.0 Stok & HPP (2026-12-18)
- Unit: replay and moving average (incl. negative stock, cost-less stock in), recipe resolution (variant replaces, add-on adds), HPP, portions left; service tests for sale + void + refund restock, stock in, opname, PIN rule.
- e2e `v36.py` phone + tablet: add Telur (2 pcs, Rp4.000) → recipe product HPP Rp2.000 · margin 80% → "Sisa 2" → two sales → "Stok habis" → sale allowed with warning (default on) → setting off → tap refused with toast, nothing in cart → opname to 5 (+Rp12.000) → "Sisa 5", history lists sales and opname → Laporan Stok card. Both pass, no page errors.
- Found and fixed while testing: number fields in recipe/opname rows stretched full width on phone (`inputBase` w-full beat w-20: added max-w + shrink-0); product stock segment labels truncated on phone (shortened).
- Full suite 424 tests, typecheck, i18n (0 missing/unused), ds:check, build:vercel pass.
