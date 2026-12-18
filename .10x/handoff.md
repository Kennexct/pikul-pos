# Handoff — restaurant and inventory roadmap (2026-12-18)

**Latest:** planning only, no code, on `claude/project-thread-0kwgy3`. Read `.10x/specs/2026-12-18-restaurant-and-inventory-roadmap.md`. Key constraints: stock must be an append-only `stockMoves` ledger (ADR-025 last-write-wins would lose concurrent decrements); orders have one payment today (`services/orders.ts completeSale`); sync pulls every 15 s; no printer support; QR ordering is the first public write surface (reuse `takeRate`). Kenny chose stock first and features per plan; spec `.10x/specs/2026-12-18-stock-foundation-design.md`, ADR-040/041, task list in `decisions/engineering-manager/stock-foundation.md`. v0.32.0 and v0.33.0 built on PR #38. Stock: `lib/stock.ts` rules, `services/stock.ts` writes (always via `putMoves`, which updates the `stockLevels` cache), `hooks/useStock`/`useStockOnMenu` for screens, `src/types/stock.ts`. Next sub-project is Pembelian (adds `in` moves with a supplier). Open: add-on option recipe editor. e2e `v36.py`. Next ADR: 042.

# Handoff — security rate limits (2026-12-04)

**Latest:** v0.31.1 on `claude/project-thread-drvt83` (ADR-039), PR open. Use `repo.takeRate(key, since, max, at)` for any new limit (never `countRate` then `addRate`). Codes: `server/codeLimits.ts` (`mayIssueCode`, `mayCheckCode`), `repo.claimCodeAttempt`. New client error `too_many_codes`. e2e: v18 needs the API without `DEV_EMAIL_CODES`, v28 with it. Next ADR: 040.

# Handoff — design consistency (2026-12-03)

**Latest:** v0.30.0 on `claude/project-thread-5b5zt6` (ADR-038). Sizes: `text-caption|meta|body-sm|body|heading|title|lead|amount|page|amount-lg|display|display-lg|receipt` (`--text-*` in `index.css`); override a shared class size with `!`. Dates: `lib/dates.ts` only. Colours outside CSS: `lib/tokens.ts` (generated, run `node scripts/ds-map.mjs` after a token change). Text actions `btnLink`, sentence links `textLink`, confirms `ConfirmSheet`. `npm run ds:check` (CI) prints `Rule: file:line …` for breaks. e2e `v33.py` = screenshots of 16 screens for before/after; `v32.py` now ends by deleting the campaign. Next ADR: 039.

# Handoff — campaign results (2026-12-01)

**Latest:** v0.31.0 (merged to main 2026-12-04, from `claude/project-thread-kwe4oo`): clearer Ubah harga form (`PriceEditSheet`, `VariantPriceRow`, `PriceHint`, `lib/priceDraft.ts`; e2e v34). Before that v0.29.0 on `claude/project-thread-rfgetu` (ADR-035 revised). Receipt items: `lib/receiptParts.ts` `normalUnitPrice`, `normalLineGross`, `itemDeductions` (promo saving + item discount), `savedAmount(order)` counts promo savings. Settings lock: `pages/Settings/EditLock.tsx` + `SettingsSection action`; e2e must press "Ubah <section>" before typing. Receipt action tiles: `btnTile` in `ReceiptShareActions`. Product form: `Sheet isLarge`. Next ADR: 038.

**Latest:** v0.28.0 on `claude/project-thread-17m80w` (ADR-037). Server: `server/campaignEventTypes.ts`, `campaignEventRepos.ts` (Neon SQL + memory), `campaignEvents.ts` (intake), `campaignStats.ts` (`buildCampaignStats`, `buildOverview`, admin routes). App: `services/campaignEvents.ts` (queue + sender), `lib/campaignDevice.ts` (device class, `kk.visitorId`), tracking hook in `components/Access/CampaignPopup.tsx` (`CampaignSheet` now takes `surface`), sends ride on `DailyTotals.tsx` (online send waits 4 s for the token refresh). Landing: `src/landing/track.ts`. Console: `admin/CampaignsPanel.tsx` (Summary + `CampaignStatsStrip`), `admin/CampaignResults.tsx`. e2e `v32.py`. Note: `v17.py` still waits for the daily-totals notice that `wait_register` now closes (stale since v0.26). Next ADR: 038.

# Handoff — item discounts, price changes, promo prices (2026-12-01)

**Latest:** v0.27.0 on `claude/project-thread-rfgetu` (ADR-035, ADR-036). Promo rules `lib/promo.ts` (`salePrice`, `fromSalePrice`, `validatePromo`, `normalizePromo`); `Product.promo`, `OrderItem.promoFrom`. Cart: `useCartStore` (`LinePrice`, lines with a discount never merge), `pages/POS/useDiscountSheets.tsx` (order + item discount, one `DiscountSheet`), `CartPanel` % button. Price change: `pages/POS/components/StockPriceSheet.tsx` (+ `SoldOutList`, `PriceEditSheet`), `services/priceChange.ts` (`StoreRules.priceChangePermission`, audit `price_change`). Shared promo UI `components/ui/PromoPrice.tsx`, `components/Promo/PromoFields.tsx`. Receipt text `lib/receiptParts.ts` (used by ReceiptView, receiptDoc, receiptText; never prints the normal price). Settings tab `discounts` (`DiscountSettings`, `DiscountForm`, `services/discounts.ts`). Report `Report.promos`, `PromoCard`. e2e `v31.py`. Next ADR: 038 (037 went to campaign results).

# Handoff — first-run tutorial (2026-12-01)

**Latest:** v0.26.0 on `claude/project-thread-jvboa8` (ADR-034, revised 2026-12-01: no setup checklist, just the coach-mark tutorial). Rules: `lib/setupGuide.ts` (`pendingTours`, `shouldAutoStart`, `TUTORIAL`; pure, tested). Tours: `lib/tours.ts` (selectors on `data-tour` attributes or ids; `doneWhen` moves on when the next screen shows). Facts + per-store memory (`meta` key `setupGuide:<storeId>` = `{startedAt}`) (no practice void any more: the practice never pays, `TourStep.blocksTap` + `hooks/usePracticeCart.ts`): `services/setupGuide.ts`. Live state `hooks/useSetupGuide.ts`; tour chain `store/useGuideStore.ts` (`startTours(ids)`). UI `components/Guide/*`: `GuideHost` (AppShell: auto-start, navigates to each tour's page, mounts `CoachMark`), `GuideCard` (HelpPage: replay). e2e: `v30.py`; `account.wait_register(page, keep_guide=False)` closes the notice and skips the tutorial. Next ADR: 035.

# Handoff — sign-up lands on the register (2026-11-30)

**Latest:** v0.26.0 (was v0.24.1) on `claude/project-thread-jvboa8` (ADR-033). `useBootstrap` boot: decision `setup` + a known store name (`signupSetup(profile, signupProfile())` in `services/signupSetup.ts`) → `createLocalStore` → session → `history.replaceState('/app/')` → ready. `OnboardingPage` now only shows with no sign-up details ("Buat toko baru saja", no-account builds). e2e helper `account.wait_register`. Existing "Langkah awal" checklist: `lib/checklist.ts`, `hooks/useChecklist.ts`, `components/Checklist/*` (base for the setup guide, part 2). Next ADR: 034.

# Handoff — Midtrans billing (2026-12-01)

**Latest:** v0.25.0 on `claude/project-thread-72zy6k` (ADR-031). Server: `server/midtrans.ts` (client, signature, `paymentKind`, `devMidtrans`), `server/billing.ts` (`overview`, `checkout`, `notification`, `checkoutStatus`, `applyPaid` → `recordPayment` with `paymentIdFor(orderId)`), `server/checkoutTypes.ts` + `checkoutRepos.ts` (table `checkouts`, migration 009). `Deps.midtrans` from `MIDTRANS_SERVER_KEY` in `vercel.ts` (null = off). App: `pages/Settings/SubscriptionSettings.tsx`, `PlanCard.tsx`, `PaymentReturn.tsx` (`?bayar=`; waits for the parent's token refresh before checking, `onPaid` kept in a ref so the check never loops), `lib/planPeriod.ts` (mirrored in `src/landing/live.ts`). Plans: `semester` added. e2e `v29.py` with `MIDTRANS_SERVER_KEY=dev-midtrans`. Next ADR: 032.

# Handoff — sign-up steps (2026-11-30)

**Latest:** v0.24.0 on `claude/project-thread-i4nn3h` (ADR-030). Sign-up UI: `pages/Auth/SignUpForm.tsx` (steps, progress, draft) + `SignUpStart` / `SignUpCodeStep` / `SignUpDetails` / `SignUpField`; draft in `services/signupDraft.ts` (`kk.signupDraft`). Server: `server/signup.ts` (`requestSignupCode` name+email, `verifySignupCode` → ticket in `login_codes`, `signUp` takes `ticket` or the old `code`). Trial length: `server/settings.ts` (`trialDays(deps)`, `app_settings.trial_days`), admin card `admin/TrialSetting.tsx` on Paket harga. Contact edit: `server/merchantEdit.ts`, `admin/MerchantContactForm.tsx`; `contact_edited_at` makes the admin WhatsApp win in `merchants.ts profileOf`. Trial end by date: `ledger.ts checkGrantInput/buildGrant` (`endsOn`). Shop profile: `syncBinding.ts` (`SetupProfile`, `fillStoreContact`), `useBootstrap.completeOnboarding`, `storeSetup.localPhone`. e2e helpers `e2e/account.py` (`sign_up_start`, `sign_up_details`, `code_for`); `e2e/v28.py`. Migration 008 before deploy. Next ADR: 031.

# Handoff — sign-up email code (2026-11-30)

**Latest:** v0.23.0 on `claude/project-thread-mkyx45` (ADR-029). With `deps.emailEnabled`, sign-up is `POST /api/auth/signup/code` (form → code mailed via `issueCode(deps, email, 'signup')` in `server/auth.ts`) then `POST /api/auth/signup` with `code`. Server in `server/signup.ts` (`requestSignupCode`, `checkSignUp`); UI `pages/Auth/SignUpForm.tsx` + `SignUpCodeStep.tsx`. Codes share `login_codes` (no migration). Test helper `server/testSignup.ts` catches the code itself. Dev: `DEV_EMAIL_CODES=1`. e2e `v27.py`. Next ADR: 030.

# Handoff — custom domain (2026-11-30)

**Latest:** v0.22.1 on `feat/custom-domain`. Canonical address is `https://www.pikulpos.site` = `APP_ORIGIN`. Server receipt links: `server/receipts.ts` `receiptLink`. App receipt links: `services/receiptShare.ts` `receiptUrl` reads `import.meta.env.VITE_APP_ORIGIN`, which `vite.config.ts` fills from `APP_ORIGIN` at build time (so changing it needs a redeploy). Landing canonical/OG are hardcoded in `scripts/landing/build.py` + `index.html`; `public/robots.txt`, `public/sitemap.xml`. Old `*.vercel.app` gets `X-Robots-Tag: noindex` (route with `has: host` in `scripts/vercel-build.mjs`); do not redirect it, devices keep their data per origin. Next ADR: 029.

# Handoff — system pages (2026-11-30)

**Latest:** v0.22.0 on `claude/project-thread-3ygnbq`. Every system page uses `components/ui/SystemScreen.tsx` (slip + code). App 404 = `pages/System/NotFoundPage.tsx` as the `*` route inside AppShell (no more redirect to Kasir). `components/System/ErrorBoundary.tsx` wraps the app in `main.tsx` and the Outlet in AppShell (`resetKey={pathname}`); `CrashScreen` shows `errorCode()` from `lib/errorCode.ts`. `useAccessStore.sessionEnded` drives the sign-in notice. Static `404.html` / `maintenance.html` are Vite entries kept out of the SW precache; routes in `scripts/vercel-build.mjs` (`handle: error`, `PIKUL_MAINTENANCE`), emulated in `vercel-local.mjs`. e2e `v26.py`. Next ADR: 029.

# Handoff — send receipts (2026-11-28)

**Latest:** v0.21.0 on `claude/project-thread-2wvt9b` (ADR-028). Receipt sharing lives in `components/Receipt/ReceiptShareActions.tsx` (used by the POS receipt sheet and Riwayat detail), `EmailReceiptSheet.tsx`, `useReceiptShare.ts`; logic in `services/receiptShare.ts` (token, `markShared`, `queueReceiptEmail`, `flushReceipts` called at the end of `runSync`). The copy is `lib/receiptDoc.ts` (mirror of `server/receiptTypes.ts`; keep both in step), PNG in `lib/receiptImage.ts`. Server: `server/receipts.ts`, `receiptCheck.ts`, `receiptHtml.ts`, `receiptRepos.ts`; `/r/<token>` routed in `scripts/vercel-build.mjs`. Dexie v6 adds `receiptShares` + `receiptEmails` (device-only, not synced). Migration 007 must run before deploy. Email needs Resend (`/api/auth/options` → `receiptEmail`). e2e `v25.py`. Next ADR: 029.

# Handoff — a new shift after closing (2026-11-25)

**Latest:** v0.20.0 on `claude/project-thread-kaitud` (ADR-027). A business day on one device now holds shifts: `DayClosing.shiftNo` (absent = 1), rules in `src/lib/shifts.ts`, drawer input filtered by the shift's time window in `services/dayClosing.ts` (`getClosings`, `getCurrentShiftNo`, `loadDrawerInput(storeId, date, shiftNo?)`). Do not add a "sell past the closing" path again: closing then selling opens the next shift. `reopenDay` refuses once the next shift started. Kas shows `ShiftsDayCard` from the second shift on. e2e `e2e/v24.py`. Next ADR: 028.

# Handoff — device sync delivered (2026-11-21)

**Latest:** v0.20.1 recognisable devices on `claude/project-thread-mgy8pd`. Device hello now carries `autoName` + `privateMode` (`src/services/deviceHello.ts`, used by sync.ts and syncBinding.ts, also on the pull query). Server `namedDevices` = owner name, else auto name, else "Perangkat N". Device list UI is `src/pages/Settings/DeviceList.tsx`; private-window banner `src/components/Access/PrivateWindowBanner.tsx`. Migration 006 must run before deploy. e2e `v23.py`. Next ADR: 028.

**Latest:** v0.19.5: the admin console's merchant name/WhatsApp/address come from the synced store row (`SyncRepo.storeProfiles()`), falling back to the sign-up fields in `accounts`. Do not show `accounts.store_name/phone` alone in the console.

**Before that:** v0.19.4: form fields in Settings cards use `fieldGrid` (equal cells, 2 per row on wide cards; SettingsSection body is `@container/card`). Do not give single fields their own max-w. Next ADR: 028.

**Earlier:** v0.19.3 on `claude/project-thread-5a5zxj`: round-4 polish. Use `NumberInput` (src/components/ui/NumberInput.tsx) for small number fields so 0 is a placeholder. Settings content is `@container/settings` with two columns from @4xl. Next ADR: 028.

**Earlier:** v0.19.2 on `claude/project-thread-5a5zxj`: round-3 polish. `SidePanel` (src/components/Layout/SidePanel.tsx) is the shared foldable tablet sub-menu; `Switch tone="danger"`; `Store.receiptPrefix` + `normalizeReceiptPrefix` in businessDate.ts; weight-sale switch lives in `WeightSaleSetting` under Mode Penjualan. Next ADR: 028.

**Earlier:** v0.19.1 on `claude/project-thread-5a5zxj`: product form fixes (pending category created on save, price input replaces its 0) and a quicker form (ProductBasics / ProductPricing / ProductVariantsEditor / ProductMoreOptions; "Simpan & tambah lagi"). e2e `e2e/v20.py`; v12/v13 updated for the folded settings and "Ada varian". Next ADR: 028.

**Latest:** v0.19.0 on `claude/project-thread-zzc5ov` (ADR-025 sync protocol + one store per account, ADR-026 cash register per device). Same account on several devices = one store, synced both ways (outbox push, cursor pull every 15 s online, last write wins, final order status never reverts). New device signs in → downloads the store → cashier. Device with a different store → "Toko mana yang dipakai di perangkat ini?" (backup file first). Settings → Sinkronisasi; Kas → Semua perangkat. Migration `db/migrations/005_device_sync.sql` (also in `neon-setup.sql`). e2e `e2e/v19.py` against `scripts/vercel-local.mjs`. Offline-only e2e scripts take base `http://host/app`. Review PASS. Next ADR: 028. Next feature candidate: merchant back-office (web view of the synced store).

# Handoff — device sync planning (2026-11-21)

**Now:** Kenny approved the device-sync spec ("build it"). ADR-025 + ADR-026 written; plan in `decisions/engineering-manager/device-sync.md` (S1, S2, C1…C6), approach in `decisions/senior-engineer/device-sync.md`. SDE starts at S1. Next ADR: 028.
# Handoff — admin click-to-edit delivered (2026-11-23)

**Latest:** built and verified on `claude/project-thread-6ibfvj` (ADR-024, review PASS). e2e: `v17.py` now has `no_open_fields` + `edit_plans`; local run needs `PASS_PRIVATE_JWK` from `scripts/gen-pass-key.mjs` in the server env. UI only, no API/DB change. Landing: Tabs sub-sections, read-only rows, one open row, Selesai changes draft, sticky Simpan publishes. Plans: read-only cards, Sheet editor with preview, constrained fields. Next ADR: 025.

# Handoff — Vercel + Neon launch delivered (2026-11-21)

**Latest:** v0.18.0 on `feat/vercel-neon-launch` (ADR-022, ADR-023). Hosting is Vercel: `npm run build:vercel` writes `.vercel/output` (static + one Node 22 function from `server/vercel.ts` + routes). Merchants sign up with owner, store, WhatsApp, city, email, password; sign in with email + password; admin sees the details under Merchant (list, sheet, search, CSV) and can make a one-time temporary password. Email (Resend) optional: only for "Lupa kata sandi". No preview/example data anywhere. DB setup: `db/neon-setup.sql` (regenerate with `node scripts/db-setup.mjs` after a new migration). e2e for accounts: `e2e/v18.py` against `scripts/vercel-local.mjs` (see e2e/README.md). Go-live: `docs/runbooks/deploy-vercel-neon.md`. Next ADR: 024.

# Handoff — admin sidebar nav delivered (2026-11-21)

**Latest:** `feat/admin-sidebar-nav` on top of `feat/admin-console-revamp`. /admin/ menu is a left sidebar (Bisnis: Ringkasan, Merchant, Pembayaran, Laporan; Situs & promosi: Paket harga, Kampanye, Konten landing) on ≥768 px and a left drawer behind "Buka menu" on a phone (ADR-021). e2e helper `tab()` in `v17.py` opens the drawer when needed. Next ADR: 022.

# Handoff — admin console revamp delivered (2026-11-21)

**Latest:** v0.17.0 on `feat/admin-console-revamp` (ADR-020, supersedes ADR-019). `/admin/` = password sign-in (`ADMIN_PASSWORD`), tabs Ringkasan, Merchant (summary only, record/cancel payment, trial days), Pembayaran (CSV), Laporan (executive report, CSV), Paket harga, Kampanye (+ register-opening placement), Konten landing. The app sends daily totals in the background (never on the sell path) with a one-time notice. Migration `db/migrations/003_admin_revamp.sql`. Review PASS; runbook `docs/runbooks/admin-console.md`; e2e `e2e/v17.py` needs wrangler + `ADMIN_PASSWORD` (args: base, out, log, password). Next ADR: 021. Next feature candidate: merchant back-office after device sync.

# Previous — admin console revamp planning (2026-11-21)

**Now:** spec approved by Kenny ("confirm … build it"). Strategy done (`decisions/cto|product-manager/admin-console-revamp.md`). Design done: ADR-020 (supersedes ADR-019), `decisions/architect|staff-engineer/admin-console-revamp.md`. Plan: `decisions/engineering-manager/admin-console-revamp.md` (A1…C3). SDE starts at A1. Next ADR: 021.

# Handoff — remove mock data (2026-11-21)

**Latest:** `feat/admin-no-signin` (on top of `feat/register-categories` incl. remove-mock-data): `/admin/` opens without email sign-in (ADR-019). Static host = preview mode (browser only); Pages Functions with `ADMIN_OPEN=1` = real saves, open to anyone with the link. Revert before launch.

**Previous:** `feat/remove-mock-data` (on top of `feat/register-categories`): a new store starts with an empty menu, no example discounts (ADR-018). Existing devices drop untouched, unsold example items once on start. e2e flows that need a menu call `skip_with_sample_menu(page)` / `add_sample_menu(page, 'kopi')` from `e2e/sample_menu.py` (the "Lewati, pakai contoh toko" button is gone; it is now "Lewati").

# Previous — v0.16 register open/close, categories, variant expand (2026-11-20)

**Latest:** v0.16 delivered on `feat/register-categories` (stacked on `feat/ui-polish` → `feat/rebrand-pikul` → `feat/v0.15-admin-console`). Register must be opened (counted float) before the first sale; count by note/coin at open and close; Kategori tab; variant expand. ADR-017, review `reviews/2026-11-20-v16-review.md`, runbook `docs/runbooks/cash-profit-backup.md` (v0.16 section).

**e2e note:** since v0.16 every older flow calls `open_register(page)` after the first-time journey.

**Never rename:** IndexedDB `kasirku`, localStorage `kasirku-cart|lang|active-member`, backup marker `app: "kasirku"`.

**To go live:** `docs/runbooks/rename-cloudflare-github.md`, then `deploy-cloudflare.md` and `admin-console.md`.
**For any new thread:** read `status.md`, the relevant `decisions/<role>/_index.md`, ADRs 013–019 and `design-system/MASTER.md`. Next ADR: 020.
