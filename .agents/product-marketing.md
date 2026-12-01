# Product Marketing Context

*Last updated: 2026-12-01 (drafted from the code at v0.24.0, the landing copy in `landing/content.json` and the product knowledge guide). Kenny to review: everything under "Proof Points" and "Customer Language" still needs real merchant input.*

## Product Overview
**One-liner:** Kasir yang tetap jalan, walau sinyal hilang. (The POS that keeps selling when the signal drops.)
**What it does:** Pikul is a cashier app for Indonesian street-food carts, warung, small cafés and market stalls. It runs in the browser on the phone or tablet the seller already owns, installs to the home screen, and saves every sale, receipt, refund, expense and register closing on the device first, so selling never waits for the internet. When online it syncs between the store's devices.
**Product category:** Aplikasi kasir / POS untuk UMKM (people search "aplikasi kasir gratis", "aplikasi kasir offline", "aplikasi kasir warung").
**Product type:** SaaS, offline-first PWA (no Play Store install).
**Business model:** Subscription per store account. 14-day free trial (length set in admin), no credit card. Plans set in admin → Paket harga; Rp49.000 / month and Rp490.000 / year are placeholders. No online payment yet: admin records payments by hand. After expiry, new sales stop; reports, history, export and backup stay open, data is never deleted.

## Target Audience
**Target companies:** Indonesian UMKM in food and retail: gerobak (bakso, mie ayam, gorengan, es teh), warung makan, kedai kopi, lapak pasar (sell by weight), small kiosks. 1 to 5 people, often the owner is the cashier.
**Decision-makers:** The owner (pemilik). Often runs the stall personally; sometimes a family member or one or two hired cashiers.
**Primary use case:** Ring up sales fast in a queue, take cash or QRIS, and know at closing whether the drawer is right.
**Jobs to be done:**
- Catat setiap penjualan tanpa buku tulis, even with no signal
- Tutup kasir tiap malam dan tahu uang laci pas atau kurang
- Tahu menu terlaris, jam ramai, dan untung bersih
**Use cases:**
- Bakso cart in a basement food court with no signal
- Coffee kiosk with variants (Panas/Dingin, Kecil/Besar) and add-ons
- Market stall selling per kg or "seharga Rp10.000"
- Warung with open tabs (Meja 3, "Mas jaket merah") and customers who pay later (bon)
- Owner with two devices (cashier phone + owner tablet) on one account

## Personas
B2C-like (owner is user and buyer). Two roles matter:
| Persona | Cares about | Challenge | Value we promise |
|---------|-------------|-----------|------------------|
| Owner-seller | Not losing money, speed in the queue, simplicity | Notes in a notebook, change in their head, drawer short at night | Sell offline, change calculated, drawer checked at closing, simple reports |
| Hired cashier | Not being blamed, easy to learn | Mistakes with change, no record of who sold what | Big buttons, Uang pas, PIN per cashier, every sale records the cashier |

## Problems & Pain Points
**Core problem:** Small sellers track money in their head or a notebook, so they can't tell where money leaks or what sells.
**Why alternatives fall short:**
- Notebook: pages get lost, no totals, no change calculation, no proof
- Bigger POS apps: shaped around cafés with steady Wi-Fi, back offices and hardware
- Cash register machines: cost money up front and do not move with a cart
**What it costs them:** Drawer shortfalls (tombok), slow queues at rush hour, guessing what to restock, no record when a cashier makes a mistake.
**Emotional tension:** "Kok uangnya kurang?" at night; fear of new tech being complicated; fear of losing data or being locked out when the signal drops.

## Competitive Landscape
**Direct:** Other Indonesian POS apps for UMKM (cloud POS subscriptions). Fall short when they assume steady internet or are built around restaurant workflows and hardware. Do not name them in public posts.
**Secondary:** Spreadsheet or notes app on the phone. No queue speed, no receipts, no drawer check.
**Indirect:** Buku tulis + kalkulator; memory. Free and familiar, but no proof and no insight.

## Differentiation
**Key differentiators:**
- Sell path never touches the network: offline is the default, not a fallback
- Runs on any phone or tablet from a link; no Play Store, no special hardware
- Built for carts: Uang pas button, sell by weight or by Rupiah amount, sold-out switch, open tabs with free-text labels
- Closing the drawer per device with "Uang di laci seharusnya" and the difference
- Sales are never deleted: voids and refunds are separate records with reason and name
**How we do it differently:** Device-first storage with background sync; Indonesian-first interface written in seller language.
**Why that's better:** No lost sales when the signal drops, no lockout during rush hour, nothing to buy.
**Why customers choose us:** "Jalan walau tanpa sinyal", free to try, works on the phone they already have.

## Objections
| Objection | Response |
|-----------|----------|
| "Ribet, saya nggak paham teknologi" | Tap the menu, tap Bayar. A setup journey and a help centre in Indonesian; a cashier learns it in one shift. |
| "Kalau HP hilang, data hilang?" | With an account, the store syncs to the server and to other devices; plus a backup file you can save to Drive or WhatsApp. |
| "QRIS-nya otomatis?" | Not yet. Pikul shows your static QRIS with the total; the cashier taps "Sudah dibayar" after the bank notification. |
| "Harus bayar berapa?" | Free for 14 days, no card. (Final prices pending.) |

**Anti-persona:** Restaurants needing kitchen display, table maps, inventory/recipe costing, barcode scanning, multi-branch management or automatic QRIS confirmation; businesses needing tax e-invoicing integrations.

## Switching Dynamics
**Push:** Drawer short at night, lost notebook, slow queues, a cloud app that froze when the signal dropped.
**Pull:** Works offline, free trial, WhatsApp receipts, closing that says "Pas".
**Habit:** "Selama ini pakai buku juga jalan"; handling cash by feel.
**Anxiety:** Complicated setup, data loss, being locked out after the trial, hidden costs.

## Customer Language
**How they describe the problem:**
- "Kok uangnya kurang?" (to be confirmed with real merchants)
- "Sinyal di sini susah"
- "Nggak sempat nyatet pas lagi rame"
**How they describe us:**
- "Kasir yang tetap jalan walau sinyal hilang" (our line; collect real quotes after launch)
**Words to use:** jualan, lapak, warung, gerobak, uang laci, kembalian, struk, tutup kasir, pas, tombok, sinyal, offline, QRIS, WhatsApp, coba gratis
**Words to avoid:** solusi, revolusioner, ekosistem, digitalisasi, all-in-one, AI, terbaik, nomor 1
**Glossary:**
| Term | Meaning |
|------|---------|
| Kasir | The selling screen |
| Tutup kasir | End-of-day drawer count and closing |
| Uang pas | Exact cash, one-tap button |
| Pesanan | Saved, unpaid orders (open bills, tabs) |
| Mode penjualan | Dine In, Takeaway, GoFood/Grab with their own prices |
| Langkah awal | First-run checklist |
| PIN pemilik | Owner PIN that locks reports, products and settings |

## Brand Voice
**Tone:** Warm, plain, a little playful; never corporate.
**Style:** Short sentences in everyday Bahasa Indonesia; "Anda" in captions, casual slang allowed in hooks and video. Show the screen, don't describe it.
**Personality:** Down-to-earth, dependable, tidy, quick, honest.
**Visual identity:** Logo = seller with a pikulan (balance = tidy books). Pandan green #0B7A5A (dominant), deep #053E2E, kunyit #F2A93B (accent, logo dot), santan #F6F1E7 (warm background). Font Plus Jakarta Sans.

## Proof Points
**Metrics:** None public yet (pre-launch).
**Customers:** None public yet.
**Testimonials:** To collect after launch.
**Value themes:**
| Theme | Proof |
|-------|-------|
| Offline first | Every sale written to IndexedDB first; outbox syncs when online; 3-day grace on the access pass |
| Pas, nggak tombok | Kas: expected drawer vs counted, difference, closing history per device |
| Fast in the queue | Uang pas, quick cash buttons, change shown large, WhatsApp receipt |
| Tahu untung | Laporan: net sales, busiest hour, best sellers, Laba with cost prices, Excel/PDF/CSV |

## Goals
**Business goal:** First paying merchants after the free trial.
**Conversion action:** Sign up for the 14-day free trial at www.pikulpos.site.
**Current metrics:** Pre-launch; track sign-ups, trial → paid and active stores in the admin console (Ringkasan).
