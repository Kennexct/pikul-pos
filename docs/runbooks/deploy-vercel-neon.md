# Runbook — deploy Pikul on Vercel + Neon (v0.18–v0.19, ADR-022 / ADR-023 / ADR-025)

One Vercel project serves everything: the landing page `/`, the cashier app `/app/` (PWA), the admin console `/admin/` and the API `/api/*`. The database is Neon Postgres. Email (Resend) is **optional**: merchants sign up and sign in with email + password.

Time needed: about 30 minutes. You need: a GitHub account with the `Kennexct/pikul-pos` repo, Node 22 on your laptop, and a browser.

---

## 1. Create the Neon database (5 min)

1. Go to <https://console.neon.tech> → sign in (GitHub sign-in is fine) → **New Project**.
   - Project name: `pikul`
   - Postgres version: the default (17)
   - Region: **AWS Asia Pacific (Singapore)** (closest to Indonesia, and the API runs in Singapore too)
   - Click **Create project**.
2. On the project dashboard click **Connect**. Keep database `neondb`, role `neondb_owner`, and copy the connection string. It looks like:
   `postgresql://neondb_owner:xxxx@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
   This is your **`DATABASE_URL`**. Keep it secret (it contains the password).
3. Create the tables. Choose one:
   - **Browser:** left menu **SQL Editor** → open `db/neon-setup.sql` from the repo in a text editor → copy everything → paste → **Run**. The last result lists 16 tables: `account_grants, account_store, accounts, admin_audit, admin_sessions, campaigns, images, login_codes, merchant_daily, payments, plans, rate_events, refresh_tokens, site_content, sync_devices, sync_records`.
   - **Terminal (Ubuntu):** `sudo apt install -y postgresql-client`, then
     `psql "postgresql://…your DATABASE_URL…" -f db/neon-setup.sql`

   The file is safe to run again; it never deletes data. It contains no example merchants. It does add the starting price plans (Bulanan Rp75.000, 6 Bulan Rp390.000, Tahunan Rp650.000), which you change later in `/admin/` → Paket harga.

> Already ran migrations 001–003 on Neon earlier? Run only `db/migrations/004_merchant_signup.sql` (or the whole `neon-setup.sql`, same result).
>
> **Upgrading to v0.19 (device sync)?** Run `db/migrations/005_device_sync.sql` (or the whole `neon-setup.sql`) **before** deploying v0.19. It only adds three tables (`account_store`, `sync_records`, `sync_devices`) and one sequence.

> **Upgrading to v0.28 (campaign results)?** Run `db/migrations/010_campaign_events.sql` (or the whole `neon-setup.sql`) **before** deploying v0.28. It adds `campaign_events` and `visitor_accounts`. Without it the app and the landing page get errors when they report pop-up views (selling is not affected) and Admin → Kampanye cannot load results. Raw events can be trimmed any time with `delete from campaign_events where at < now() - interval '13 months';`.

> **Upgrading to v0.25 (Midtrans payment, launch prices)?** Run `db/migrations/009_midtrans_checkout.sql` (or the whole `neon-setup.sql`) **before** deploying v0.25. It adds the `checkouts` table, sets Bulanan to Rp75.000 and Tahunan to Rp650.000 (only where they still hold the old Rp49.000 / Rp490.000 placeholders) and adds the 6 Bulan plan (Rp390.000). Without it every "Bayar" press fails with a server error.

> **Upgrading to v0.24 (sign-up in steps)?** Run `db/migrations/008_signup_steps.sql` (or the whole `neon-setup.sql`) **before** deploying v0.24. It adds `accounts.address`, `accounts.contact_edited_at`, the `app_settings` table, and lets a trial change be negative. Without it new sign-ups fail with a server error.

> **Upgrading to v0.21 (send receipts)?** Run `db/migrations/007_receipt_shares.sql` (or the whole `neon-setup.sql`) **before** deploying v0.21. It adds one table (`receipt_shares`). Without it the receipt link page says "not found" and email is not sent (selling and WhatsApp keep working).

> **Upgrading to v0.20.1 (recognisable devices)?** Run `db/migrations/006_device_names.sql` (or the whole `neon-setup.sql`) **before** deploying v0.20.1. It adds two columns to `sync_devices` (`auto_name`, `private_mode`). Without it every push and pull fails and the app shows "Sinkronisasi tertunda" (selling keeps working).

## 2. Make the access-pass keys (2 min)

On your laptop, in the repo folder:

```bash
cd ~/pikul-pos
npm ci
node scripts/gen-pass-key.mjs
```

It prints two lines:
- `PASS_PRIVATE_JWK='{…"d":…}'` → secret, server only.
- `VITE_PASS_PUBLIC_JWK='{…}'` → public, goes into the app build.

Copy the JSON **inside** the single quotes for each (from `{` to `}`). Save both in your password manager. If you lose the private key, make a new pair and set both again; every device then signs in once more.

## 3. Choose the admin password

Pick a long passphrase, at least 12 characters (for example four random words). This is **`ADMIN_PASSWORD`**, the only way into `/admin/`.

## 4. Create the Vercel project (10 min)

1. <https://vercel.com/new> → **Import Git Repository** → pick `Kennexct/pikul-pos` (give Vercel access to the repo if asked).
2. On the configure screen:
   - **Framework Preset:** `Other` (the repo's `vercel.json` sets this).
   - **Build and Output Settings:** leave all three empty / not overridden. `vercel.json` runs `npm ci` and `npm run build:vercel`, which writes `.vercel/output` (static site + API function + routes). **Do not set Output Directory to `dist`.** If you imported the repo before as a static site, open **Settings → Build and Deployment** and switch off any Output Directory / Build Command override.
   - **Root Directory:** `./`
3. Open **Environment Variables** and add these (tick Production and Preview):

| Name | Value | Notes |
|---|---|---|
| `DATABASE_URL` | the Neon connection string | mark **Sensitive** |
| `PASS_PRIVATE_JWK` | private key JSON from step 2 | mark **Sensitive** |
| `VITE_PASS_PUBLIC_JWK` | public key JSON from step 2 | used at build time; without it the app builds with no sign-in |
| `ADMIN_PASSWORD` | your passphrase (12+ characters) | mark **Sensitive** |
| `APP_ORIGIN` | `https://www.pikulpos.site` (or `https://<your-project>.vercel.app` before you have a domain) | the address in receipt links (WhatsApp, email, `/r/…` page); also read at build time, so redeploy after a change |

   Optional (leave out for now):

| Name | When |
|---|---|
| `RESEND_API_KEY`, `MAIL_FROM` | once a Resend sending domain is verified: **every sign-up must enter a 6-digit email code before the account exists** (ADR-029), and turns on "Lupa kata sandi" by email code and the receipt **Email** button (ADR-028; sent as `"<Nama toko> via Pikul" <address of MAIL_FROM>`, reply-to the owner, 100 per store per day). `MAIL_FROM` like `Pikul <struk@yourdomain.id>` |
| `GOOGLE_CLIENT_ID` + `VITE_GOOGLE_CLIENT_ID` | Google sign-in button for existing accounts |

   Never set `DEV_MODE` on Vercel (the server ignores it in Production anyway).
4. **Settings → General → Node.js Version:** `22.x`.
5. Click **Deploy**. The build log should end with `Vercel output ready: .vercel/output (function … KB)`.

> Alternative for step 1: Vercel **Storage → Marketplace → Neon** creates a Neon database and adds `DATABASE_URL` to the project for you. You still run `db/neon-setup.sql` in that database's SQL Editor.

## 5. Check it works (5 min)

Replace `https://www.pikulpos.site` with your URL if it differs.

```bash
curl -s https://www.pikulpos.site/api/auth/options      # {"emailReset":false,"google":false}
curl -s https://www.pikulpos.site/api/public/landing | head -c 200   # JSON with "plans"
```

1. Open `https://…/admin/` → sign in with `ADMIN_PASSWORD`. Merchant shows "Tidak ada merchant" (no example data).
2. On your phone open `https://…/app/` → tab **Daftar** → fill owner, store, WhatsApp, city, email, password → **Daftar dan mulai 14 hari gratis**. The first-time setup opens with the store name filled in.
3. Back in `/admin/` → **Merchant**: the new store is listed with owner, email, WhatsApp, city. Open it: **Data pendaftaran** shows everything; **Unduh CSV** exports the list.
4. On another device: `/app/#masuk` → sign in with the same email and password.
5. `/admin/` → **Paket harga**: set your real prices.

## 6. Custom domain (live: `www.pikulpos.site`)

1. Vercel → project → **Settings → Domains**: `www.pikulpos.site` serves Production; `pikulpos.site` redirects (308) to it. Keep `<project>.vercel.app` serving Production too (do not redirect it): phones that installed the app from that address keep their data there.
2. **Settings → Environment Variables** → `APP_ORIGIN` = `https://www.pikulpos.site` (no trailing slash) → **Redeploy** (Deployments → latest → ⋯ → Redeploy). Receipt links made by the server and by the app then use the new domain.
3. If Google sign-in is on: Google Cloud console → the OAuth client → **Authorized JavaScript origins** → add `https://www.pikulpos.site` (keep the vercel.app one).
4. If email is on: verify `pikulpos.site` in Resend and set `MAIL_FROM` like `Pikul <struk@pikulpos.site>`.
5. Check: `curl -sI https://www.pikulpos.site/ | grep -i robots` shows nothing; the same on the vercel.app address shows `X-Robots-Tag: noindex` (the old address stays out of search). The landing page has `<link rel="canonical" href="https://www.pikulpos.site/">`, and `robots.txt` / `sitemap.xml` point at the new domain.

**Data on a device stays with the address it was opened on.** The app keeps its data in the browser per address, so a device that used `pikul-pos.vercel.app` starts empty on `www.pikulpos.site`. Signed-in stores sync, so signing in on the new address brings the store back; a store that never signed in must keep using the old address (or export a backup and import it on the new one).

## Resend email (sign-up code, password reset, receipt email)

1. resend.com → sign up → **Domains → Add domain** → `pikulpos.site`, region **Tokyo (ap-northeast-1)**.
2. Resend lists 3–4 records. Vercel → **Domains** → `pikulpos.site` → **DNS Records** → add each one exactly as Resend shows it. In Vercel's **Name** field type only the part before `.pikulpos.site`. Current Resend accounts give (as set up on 2026-11-30):

| Type | Name (Vercel) | Value |
|---|---|---|
| TXT | `resend._domainkey` | the long `p=MIGf…` key from Resend |
| CNAME | `send` | `send.forge.rmta.net.` |
| CNAME | `rsend` | `rsend-apne1.forge.rmta.net.` (region-specific) |
| TXT | `_dmarc` (optional) | `v=DMARC1; p=none;` |

   Older Resend setups use MX `send` → `feedback-smtp.<region>.amazonses.com` (priority 10) + TXT `send` → `v=spf1 include:amazonses.com ~all` instead of the CNAMEs. Never add both: a CNAME cannot share its name with other records.
3. Back in Resend press **Verify DNS Records**; wait until the domain shows **Verified** (minutes, up to a few hours).
4. Resend → **API Keys → Create API key**, permission **Sending access**, domain `pikulpos.site`. Copy the `re_…` key (shown once).
5. Vercel → project → **Settings → Environment Variables** (Production): `RESEND_API_KEY` = the key (mark Sensitive), `MAIL_FROM` = `Pikul <noreply@pikulpos.site>`. Then **Deployments → latest → ⋯ → Redeploy**.
6. Check: `https://www.pikulpos.site/api/auth/options` shows `"signupCode":true`. Sign up with a real address in a private window: a code email arrives ("Kode verifikasi Pikul: 123456"), the account exists only after the code. Resend → **Emails** shows each send.

## Midtrans online payment (v0.25, ADR-031)

Merchants pay in the app: Pengaturan → Langganan → **Bayar** opens the Midtrans Snap page (QRIS, GoPay, ShopeePay, bank transfer / VA, cards: whatever is on in Snap Preferences). Midtrans tells the server when it is paid; the paid days are added after the current end date and the payment shows in `/admin/` → Pembayaran (recorded by `midtrans`, reference = the order number `PKL-…`).

1. Midtrans dashboard (dashboard.midtrans.com). Start with the **Sandbox** environment (switch at the top left), repeat for **Production** when going live.
2. **Settings → Access Keys:** copy the **Server Key** (sandbox ones start with `SB-Mid-server-`). The Client Key is not needed: the app uses the Snap redirect page, not snap.js.
3. Vercel → project → **Settings → Environment Variables** → Production: `MIDTRANS_SERVER_KEY` = the server key, mark **Sensitive**. There is no separate sandbox switch: an `SB-` key talks to the sandbox, a key without it to production. Then **Redeploy**.
4. First open `https://www.pikulpos.site/api/billing/midtrans/notify` in a browser: it must say `"midtrans":"sandbox"` (or `production`). `off` = the key is not loaded yet (redeploy after adding it); a 404 page = the deploy with Midtrans is not live yet.
   Midtrans → **Settings → Payment → Notification URL**: `https://www.pikulpos.site/api/billing/midtrans/notify`. Press **Test notification URL**: the answer is `200` with `"ignored":"unknown_order"` (a test order is not one of ours), which proves the URL and key match. Real notifications are trusted by signature, or, if the signature does not match (newer scoped keys), confirmed with Midtrans' status API using the same key.
5. Same page, **Finish / Unfinish / Error Redirect URL**: `https://www.pikulpos.site/app/pengaturan?tab=subscription`. Each payment also sends its own finish URL with the order number, so this is only a fallback.
6. **Settings → Snap Preferences:** turn on the methods you want (QRIS, GoPay, ShopeePay, bank transfer are the usual ones for warung). Unfinished Snap links expire after 24 hours.
7. Check: sign in, Pengaturan → Langganan shows a "Bayar" button on each plan; pay the cheapest plan with the sandbox simulator (docs.midtrans.com → Testing payments, e.g. the QRIS / GoPay simulator). Back in the app the card says "Pembayaran diterima", and `/admin/` → Pembayaran lists it.
8. Going live: Midtrans must approve the account for production first. Then put the **Production** server key in `MIDTRANS_SERVER_KEY`, set the same Notification and Redirect URLs in the Production dashboard, redeploy.

**Refunds:** Midtrans refunds are done in the Midtrans dashboard. Then cancel the payment in `/admin/` → Merchant → Pembayaran (it takes the days off again). Without `MIDTRANS_SERVER_KEY` the app shows the plans with "Pembayaran online segera hadir" as before.

## Day-to-day

- **Merchant forgot the password (no Resend):** `/admin/` → Merchant → open the store → **Buat kata sandi sementara** → **Kirim lewat WhatsApp**. Their old password and all their devices are signed out; they change it in Pengaturan → Langganan & akun → Ganti kata sandi.
- **Turn on email codes (sign-up OTP + reset):** see "Resend email" above. Without it, sign-up has no code step and "Lupa kata sandi?" points to the admin.
- **Changing a `VITE_…` variable** needs a redeploy (it is baked into the app at build time). Server variables apply on the next request after a redeploy too.
- **Landing / plans / campaign edits** show on the public site within 60 seconds (CDN cache).
- **Cleanup (monthly, optional):** in Neon SQL Editor: `delete from rate_events where at < now() - interval '7 days';`

## Device sync (v0.19, ADR-025 / ADR-026)

Every device signed in to the same account shares one store: menu, sales, customers, expenses, settings. Each device keeps its **own cash drawer** (open / close register); the owner sees all drawers in Kas → **Semua perangkat**.

**First rollout for a merchant who already has more than one device:**
1. Update the **main** phone or tablet first (the one with the real sales). Open the app online once; it uploads its store to the account (Pengaturan → **Sinkronisasi** shows "Tersinkron …").
2. Then open the app on the other devices. A device that already has its own store asks **"Toko mana yang dipakai di perangkat ini?"** → choose **Pakai toko dari akun**. The app saves a backup file of the old local store first, then downloads the account store.
3. A brand-new device just signs in and lands on the cashier with the menu ("Mengunduh data toko…").

**Notes:**
- Selling never waits for sync. Changes go out every 15 seconds while online, and when the app comes back to the screen.
- If two devices edit the same product, the later edit wins. Paid / voided orders never go back to "open".
- **Pakai toko perangkat ini** (on the choice screen) replaces the account store with this device's store; it asks for the account password and the old account store is saved as a backup file first.
- Data on the server: table `sync_records` (one row per record, JSON). Check size in Neon: `select count(*), pg_size_pretty(sum(pg_column_size(data))) from sync_records;`
- Rollback to v0.18 is safe: the sync tables are simply unused; each device keeps its data.

## Maintenance page and 404 (v0.22)
- Unknown addresses outside `/app/` and `/admin/` answer with `404.html` (status 404). Inside `/app/` the app shows its own 404 with the menu.
- To take the site down for maintenance: in Vercel → Settings → Environment Variables add `PIKUL_MAINTENANCE=1` (Production) and redeploy. The landing page and `/admin/` then answer with `maintenance.html` (status 503, `Retry-After: 1800`). `/app/` keeps selling offline and sync retries; `/api/` is not blocked, so stop risky jobs yourself.
- To end it: remove the variable and redeploy.

## When something is wrong

| What you see | Cause | Fix |
|---|---|---|
| `/admin/` says "Server API belum tersambung" | The API function was not deployed (static-only build) | Check the build log ends with "Vercel output ready"; clear any Output Directory override; redeploy |
| `/admin/` says "Konsol belum aktif" | `ADMIN_PASSWORD` missing or shorter than 12 | Set it, redeploy |
| API answers `{"error":"server_error"}` | Missing `DATABASE_URL` / `PASS_PRIVATE_JWK` / `APP_ORIGIN`, or Neon unreachable | Vercel → project → **Logs**: look for `missing_config` or `api_error` |
| App opens without any sign-in page | `VITE_PASS_PUBLIC_JWK` was not set at build time | Set it, redeploy |
| "Sesi berakhir" on every device after a deploy | `PASS_PRIVATE_JWK` changed | Expected after a key change; everyone signs in once |
| Sign-up says "relation … does not exist" in Logs | `neon-setup.sql` not run | Run step 1.3 |
| Pengaturan → Sinkronisasi stays "Sinkronisasi tertunda"; Logs show `relation "sync_records" does not exist` | Migration 005 not run | Run `db/migrations/005_device_sync.sql` |
| New sign-ups fail at the last step; Logs show `column "address" of relation "accounts" does not exist` | Migration 008 not run | Run `db/migrations/008_signup_steps.sql` |
| Receipt links (`/r/…`) say "Struk tidak ditemukan" right after sharing; Logs show `relation "receipt_shares" does not exist` | Migration 007 not run | Run `db/migrations/007_receipt_shares.sql` |
| Sign-up shows no code step | `RESEND_API_KEY` / `MAIL_FROM` not set, or no redeploy after setting them | `/api/auth/options` must show `"signupCode":true` |
| Code email never arrives | Domain not **Verified** in Resend, or `MAIL_FROM` uses another domain | Resend → Emails shows the error; Vercel Logs show `resend_403` / `resend_422` |
| No Email button under the receipt | `RESEND_API_KEY` / `MAIL_FROM` not set (the button needs a signed-in store too) | Set both, redeploy |
| Sync stays "Sinkronisasi tertunda" after deploying v0.20.1; Logs show `column "auto_name" ... does not exist` | Migration 006 not run | Run `db/migrations/006_device_names.sql` |
| "{n} data ditolak server" in Sinkronisasi | A record was too large (>1.5 MB) or malformed | Usually a huge product photo; re-save the product with a smaller photo |

**Rollback:** Vercel → **Deployments** → pick the last good one → **⋯ → Promote to Production**. Database changes in 004 only add columns, so older code keeps working.

**Selling never depends on any of this:** the cashier works offline from the device; the server is only for sign-up, sign-in, renewals of the access pass, device sync and the admin console.
