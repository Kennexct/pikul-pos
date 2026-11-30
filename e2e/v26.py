"""v0.22: system pages. Site 404 (/404.html, real 404 status), the app's own 404 inside /app/ (menu stays,
"Ke Kasir" returns), the maintenance page, and the missing-receipt page at /r/<token>.
Runs against the Vercel output served locally (billing off is fine):
  npm run build:vercel && DEV_MODE=1 APP_ORIGIN=http://localhost:4173 PASS_PRIVATE_JWK=... node scripts/vercel-local.mjs 4173 &
Usage: python3 e2e/v26.py http://localhost:4173 OUT"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sample_menu import skip_with_sample_menu  # noqa: E402

BASE, OUT = sys.argv[1:3]
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
errors = []


def shot(page, name):
    page.wait_for_timeout(300)
    page.screenshot(path=f'{OUT}/{name}.png')


def slip_total(page):
    return page.locator('main dl + div span').last.inner_text()


def run(p, name, viewport, is_mobile):
    browser = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    ctx = browser.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile, device_scale_factor=2)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    expected_404 = ('/harga-lama', '/r/AAAAAAAAAAAAAAAAAAAAAA')
    page.on('response', lambda r: r.status >= 400 and not r.url.endswith(expected_404) and errors.append(f'{name}: {r.status} {r.url}'))

    # 1. Site 404: a real 404 status, the slip shows the address, buttons go home and to the app.
    res = page.goto(BASE + '/harga-lama')
    assert res.status == 404, res.status
    page.get_by_role('heading', name='Halaman ini tidak ada').wait_for()
    assert page.locator('#slip-path').inner_text() == '/harga-lama'
    assert slip_total(page) == '404'
    assert page.get_by_role('link', name='Ke beranda').get_attribute('href') == '/'
    assert page.get_by_role('link', name='Buka kasir').get_attribute('href') == '/app/'
    shot(page, f'{name}-n1-site-404')

    # 2. Maintenance page (served with 503 when the build switch is on).
    page.goto(BASE + '/maintenance.html')
    page.get_by_role('heading', name='Pikul sedang dirawat sebentar').wait_for()
    assert slip_total(page) == '503'
    shot(page, f'{name}-n2-maintenance')

    # 3. Missing receipt link.
    res = page.goto(BASE + '/r/AAAAAAAAAAAAAAAAAAAAAA')
    assert res.status == 404, res.status
    page.get_by_role('heading', name='Struk tidak ditemukan').wait_for()
    shot(page, f'{name}-n3-receipt-missing')

    # 4. Inside the app: an unknown address shows the app's 404 with the menu, "Ke Kasir" goes back to selling.
    page.goto(BASE + '/app/')
    skip_with_sample_menu(page)
    page.goto(BASE + '/app/menu-lama')
    page.get_by_role('heading', name='Halaman ini tidak ada').wait_for()
    assert page.get_by_text('/app/menu-lama', exact=True).is_visible()
    assert page.get_by_role('navigation').first.is_visible(), 'menu stays on the app 404'
    shot(page, f'{name}-n4-app-404')
    page.get_by_role('link', name='Ke Kasir').click()
    page.get_by_role('searchbox', name='Cari produk').wait_for()
    browser.close()


with sync_playwright() as p:
    run(p, 'tablet', {'width': 1024, 'height': 768}, False)
    run(p, 'phone', {'width': 390, 'height': 844}, True)

print('ERRORS:', errors or 'none')
