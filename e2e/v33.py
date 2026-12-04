"""v0.30 design consistency: screenshots of every main screen on phone and tablet, used to compare before / after a
token or shared-class change (type scale, icon sizes, btnLink, ConfirmSheet, date helper).
A sale (cash) and a QRIS payment screen, then Riwayat + receipt, Kas, Pesanan, Produk + form, Pelanggan, Laporan,
Pengaturan, Bantuan. Prints ERRORS: none when no page errors, console errors or failed requests occurred.
Usage: python3 e2e/v33.py http://localhost:4173/app OUT [phone|tablet]   (build without VITE_PASS_PUBLIC_JWK, `npx vite preview`)"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sample_menu import skip_with_sample_menu  # noqa: E402

BASE, OUT = sys.argv[1:3]
ONLY = sys.argv[3] if len(sys.argv) > 3 else None
VIEWPORTS = {'phone': ({'width': 390, 'height': 844}, True), 'tablet': ({'width': 1180, 'height': 820}, False)}
errors = []
os.makedirs(OUT, exist_ok=True)


def shot(page, name):
    page.wait_for_timeout(450)
    page.screenshot(path=f'{OUT}/{name}.png')


def close_dialog(page):
    page.keyboard.press('Escape')
    page.get_by_role('dialog').wait_for(state='detached')


def run(p, name, viewport, is_mobile):
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
    ctx = browser.new_context(locale='id-ID', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile, device_scale_factor=1)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'{name} pageerror: {e}'))
    page.on('console', lambda m: m.type == 'error' and errors.append(f'{name} console: {m.text}'))
    page.on('requestfailed', lambda r: errors.append(f'{name} requestfailed: {r.url}'))
    page.goto(BASE)
    skip_with_sample_menu(page)

    page.goto(BASE + '/kas')
    page.get_by_role('button', name='Buka kasir').first.click()
    shot(page, f'{name}-01-open-register')
    page.get_by_role('dialog').get_by_role('button', name='Buka kasir').click()
    page.get_by_role('dialog').wait_for(state='detached')
    shot(page, f'{name}-02-kas')

    page.goto(BASE)
    page.get_by_role('button', name='Es Teh').first.wait_for()
    shot(page, f'{name}-03-kasir')
    page.get_by_role('button', name='Kerupuk').first.click()
    page.get_by_role('button', name='Bakso Urat').first.click()
    page.get_by_role('button', name='Telur').click()
    shot(page, f'{name}-04-variant')
    page.get_by_role('button', name='Tambah ke pesanan').click()
    if is_mobile:
        page.get_by_role('button', name='Lihat pesanan').click()
    shot(page, f'{name}-05-cart')
    page.get_by_role('button', name='Bayar').click()
    page.get_by_role('button', name='Uang pas').wait_for()
    page.get_by_role('button', name='Rp50.000').click()
    shot(page, f'{name}-06-payment')
    page.get_by_role('button', name='Selesaikan pembayaran').click()
    page.get_by_text('Pembayaran berhasil').wait_for()
    shot(page, f'{name}-07-receipt')
    page.get_by_role('button', name='Transaksi baru').click()

    for path, label in [('/riwayat', '08-riwayat'), ('/pesanan', '09-pesanan'), ('/produk', '10-produk'),
                        ('/pelanggan', '12-pelanggan'), ('/laporan', '13-laporan'), ('/pengaturan', '14-pengaturan'),
                        ('/bantuan', '15-bantuan')]:
        page.goto(BASE + path)
        page.get_by_role('heading').first.wait_for()
        shot(page, f'{name}-{label}')
        if path == '/produk':
            page.get_by_role('button', name='Produk', exact=True).first.click()
            page.get_by_role('dialog').wait_for()
            shot(page, f'{name}-11-product-form')
            close_dialog(page)
    page.goto(BASE + '/halaman-tidak-ada')
    page.get_by_role('heading').first.wait_for()
    shot(page, f'{name}-16-not-found')
    browser.close()


with sync_playwright() as p:
    for vp_name, (vp, mobile) in VIEWPORTS.items():
        if ONLY and vp_name != ONLY:
            continue
        run(p, vp_name, vp, mobile)
print('ERRORS:', errors or 'none')
