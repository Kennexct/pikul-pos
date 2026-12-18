# Staff Engineer — index

[DISCOVERED] ECC conventions: KISS/DRY/YAGNI, immutability, files < 400 lines, early returns, named constants, `import type`, no `any`, no console.log.
[DISCOVERED] Design system: `design-system/MASTER.md` — semantic tokens only, shared components (Sheet, SegmentedControl, Tabs, Switch, Select, EmptyState, PageHeader).
[DISCOVERED] Money = integer Rupiah everywhere; `num` utility for tabular figures.
[DISCOVERED] Errors: services throw `Error` with Indonesian user-facing messages; UI shows via react-hot-toast.

## Features
- reports-export — one-definition rule, DRY extractions, bundle discipline → `reports-export.md`
- staff-pin — single rule function, secrets hygiene → `staff-pin.md`
- register-categories (v0.16) — ADR-017 → `register-categories.md`
- admin-console-revamp (v0.17) → `admin-console-revamp.md`
- `admin-sidebar-nav` — admin console left sidebar (ADR-021)

- vercel-neon-launch (v0.18) — ADR-022, ADR-023 → `vercel-neon-launch.md`

- device-sync (v0.19) — ADR-025, ADR-026 → `device-sync.md`
- `admin-click-to-edit` — read-only-first landing + plan editors (ADR-024) → `admin-click-to-edit.md`
- [stock-foundation](stock-foundation.md) — stock and HPP, features per plan (2026-12-18)
