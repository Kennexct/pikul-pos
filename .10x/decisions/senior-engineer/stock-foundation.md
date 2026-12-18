# Senior engineer — stock foundation (2026-12-18)
- Plan of account: needs payments → `featuresFor` reads `repo.listPayments({accountId, limit: 20})` only for paid accounts; trial skips it. Errors → all on (never block sign-in).
- Pass size: ids only, ≤ 10 short strings.
- Tricky: `completeSale` transaction must include `stockMoves` + `stockLevels` + outbox; recipe resolution for variants/options; measured qty decimals; float drift → round qty to 4 decimals.
