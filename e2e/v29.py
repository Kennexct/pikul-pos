"""v0.25 (ADR-031) Midtrans billing and launch prices, against the Vercel output served by scripts/vercel-local.mjs with
DEV_MODE=1 MIDTRANS_SERVER_KEY=dev-midtrans (the dev Snap sends the merchant straight back and reports the order paid by QRIS):
landing shows Bulanan Rp75.000 / 6 Bulan Rp390.000 / Tahunan Rp650.000 → sign up → Langganan shows the three plans with
"Bayar" → pay 6 Bulan → back on Langganan: "Pembayaran diterima", status "Aktif sampai", payment history. Phone and tablet.
Usage: python3 e2e/v29.py http://localhost:4173 OUT"""
import os
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from account import sign_up  # noqa: E402

BASE, OUT = sys.argv[1:3]
errors = []
VIEWPORTS = {'phone': ({'width': 390, 'height': 844}, True), 'tablet': ({'width': 1024, 'height': 768}, False)}
PRICES = ['Rp75.000', 'Rp390.000', 'Rp650.000']


def shot(page, name, full=False):
    page.wait_for_timeout(400)
    page.screenshot(path=f'{OUT}/{name}.png', full_page=full)


def run(browser, name, viewport, is_mobile):
    ctx = browser.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile, device_scale_factor=2)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    page.on('response', lambda r: r.status >= 500 and errors.append(f'{name}: {r.status} {r.url}'))

    # Landing: live plans from /api/public/landing, three paid cards after the free trial.
    page.goto(BASE + '/')
    grid = page.locator('#paket-grid')
    grid.scroll_into_view_if_needed()
    page.locator('[data-plan-card="semester"]').wait_for()
    cards = grid.locator('[data-plan-card]')
    assert cards.count() == 3, cards.count()
    for price in PRICES:
        assert grid.get_by_text(price, exact=True).count() == 1, price
    for unit in ['/ bulan', '/ 6 bulan', '/ tahun']:
        assert grid.get_by_text(unit, exact=True).count() == 1, unit
    grid.screenshot(path=f'{OUT}/{name}-p1-landing-prices.png')

    # Sign up, skip the first-time setup, open Langganan.
    page.goto(BASE + '/app/#daftar')
    sign_up(page, f'bayar-{name}-{int(time.time())}@warung.id', store=f'Warung Bayar {name}')
    page.get_by_role('button', name='Lewati', exact=True).click()
    page.get_by_role('navigation').first.wait_for()
    page.goto(BASE + '/app/pengaturan?tab=subscription')
    got_it = page.get_by_role('button', name='Mengerti')
    try:
        got_it.wait_for(timeout=3000)
        got_it.click()
    except Exception:  # noqa: BLE001 - the notice is shown once per device
        pass
    page.get_by_text('Coba gratis, sisa').wait_for()
    for price in PRICES:
        page.get_by_role('button', name=f'Bayar {price}').wait_for()
    assert page.get_by_text('Pembayaran online segera hadir.').count() == 0
    shot(page, f'{name}-p2-plans', full=True)

    # Pay 6 Bulan: dev Snap returns to Langganan with ?bayar=PKL-…
    page.get_by_role('button', name='Bayar Rp390.000').click()
    page.wait_for_url('**/app/pengaturan?tab=subscription&bayar=PKL-*')
    page.get_by_text('Pembayaran diterima. Langganan aktif sampai').wait_for()
    page.get_by_text('Aktif sampai').first.wait_for()
    page.get_by_text('Riwayat pembayaran').wait_for()
    history = page.locator('section', has_text='Riwayat pembayaran')
    assert history.get_by_text('6 Bulan').count() >= 1
    assert history.get_by_text('Rp390.000').count() >= 1
    shot(page, f'{name}-p3-paid', full=True)
    page.get_by_role('button', name='Tutup').click()
    page.wait_for_url('**/app/pengaturan?tab=subscription')
    page.get_by_text('Pembayaran diterima').wait_for(state='detached')
    ctx.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    for n, (vp, mobile) in VIEWPORTS.items():
        run(browser, n, vp, mobile)
    browser.close()

print('ERRORS:', errors or 'none')
sys.exit(1 if errors else 0)
