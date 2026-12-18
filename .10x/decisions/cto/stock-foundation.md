# CTO — stock foundation and features per plan (2026-12-18)
- **Build, not buy.** Inventory must live inside the offline sell path (same Dexie transaction as the order); no third-party inventory service can do that. Competitors (Majoo, Moka, ESB) bundle it, so it is table stakes for F&B.
- **Features per plan** (Kenny): pricing becomes a console decision, not a code change. Enforced in the app via the signed pass; server enforcement only for features that cost us money later (table QR).
- **Order:** v0.32.0 features per plan (small, unblocks gating for every later feature), v0.33.0 stock + HPP.
- Risk: stock adds the largest data growth since sales (moves per ingredient per sale). Accepted; `sync_records` handles it (ADR-025 sizing: ~1 GB per 500k orders, moves are ~300 B).
