"""v0.25 (ADR-032) setup guide and tutorial, against the Vercel output served by scripts/vercel-local.mjs with
DEV_MODE=1 (no email codes): sign-up → register → welcome → guide → the four tours (add product, QRIS, open register,
practice sale voided at the end) → "siap jualan" → Bantuan shows the guide done. Phone and tablet.
Usage: python3 e2e/v29.py http://localhost:4173 OUT"""
import os
import re
import sys
import time

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from account import sign_up_details, sign_up_start, wait_register  # noqa: E402

BASE, OUT = sys.argv[1:3]
APP = BASE + '/app'
QRIS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'qris.png')
VIEWPORTS = {'phone': ({'width': 390, 'height': 844}, True), 'tablet': ({'width': 1180, 'height': 820}, False)}
errors = []
os.makedirs(OUT, exist_ok=True)


def shot(page, name):
    page.wait_for_timeout(450)
    page.screenshot(path=f'{OUT}/{name}.png')


def coach(page):
    return page.get_by_test_id('coach-mark').get_by_role('dialog')


def coach_step(page, text):
    expect(coach(page)).to_contain_text(text, timeout=10_000)


def open_guide(page, is_phone):
    page.get_by_role('button', name='Lanjutkan').click()
    page.get_by_text('Siapkan toko untuk jualan').first.wait_for()


def run(browser, name, viewport, is_mobile):
    is_phone = name == 'phone'
    ctx = browser.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile, device_scale_factor=2)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    page.goto(APP + '/')
    sign_up_start(page, f'panduan-{name}-{int(time.time() * 1000)}@warung.id', owner='Pak Kumis')
    sign_up_details(page, store='Bakso Pak Kumis', phone='0812 3456 7890', address='Jl. Melati 3, Bandung')
    wait_register(page, keep_guide=True)
    got_it = page.get_by_role('button', name='Mengerti')
    got_it.wait_for()
    assert page.get_by_text('Bakso Pak Kumis sudah terdaftar').count() == 0, 'welcome waits for the data notice'
    got_it.click()

    # 1. Welcome, once; then the guide.
    page.get_by_text('Bakso Pak Kumis sudah terdaftar').wait_for()
    shot(page, f'{name}-g1-welcome')
    page.get_by_role('button', name='Mulai panduan').click()
    page.get_by_text('Panduan mulai · 0 dari 4 selesai').wait_for()
    shot(page, f'{name}-g2-guide')

    # 2. Product tour: tap the real button, fill the form, save.
    page.get_by_role('button', name='Tunjukkan caranya').click()
    coach_step(page, 'Mulai dari sini')
    shot(page, f'{name}-g3-coach-add-product')
    page.locator('[data-tour="add-product"]').click()
    coach_step(page, 'Nama produk')
    page.locator('#product-name').fill('Bakso Urat')
    coach(page).get_by_role('button', name='Lanjut').click()
    coach_step(page, 'Harga jual')
    page.locator('#base-price').fill('15000')
    shot(page, f'{name}-g4-coach-price')
    coach(page).get_by_role('button', name='Lanjut').click()
    coach_step(page, 'Simpan')
    page.locator('[data-tour="product-save"]').last.click()
    page.get_by_test_id('coach-mark').get_by_role('dialog').wait_for(state='detached')

    # 3. Strip on Kasir, then the payments tour.
    page.goto(APP + '/')
    page.get_by_role('button', name='Lanjutkan').wait_for()
    assert 'Atur cara pembayaran' in page.locator('body').inner_text(), 'strip names the next step'
    shot(page, f'{name}-g5-strip')
    open_guide(page, is_phone)
    page.get_by_role('button', name='Tunjukkan caranya').click()
    coach_step(page, 'Gambar QRIS toko')
    shot(page, f'{name}-g6-coach-qris')
    page.locator('input[type="file"]').first.set_input_files(QRIS)
    page.get_by_text('Gambar QRIS disimpan').wait_for()
    coach(page).get_by_role('button', name='Lanjut').click()
    coach_step(page, 'Cara bayar lain')
    coach(page).get_by_role('button', name='Selesai').click()

    # 4. Register tour.
    page.goto(APP + '/')
    open_guide(page, is_phone)
    expect(page.get_by_text(re.compile(r'Panduan mulai · 2 dari 4 selesai'))).to_be_visible()
    page.get_by_role('button', name='Tunjukkan caranya').click()
    coach_step(page, 'Buka kasir hari ini')
    page.locator('[data-tour="open-register"]').click()
    coach_step(page, 'Modal awal')
    page.locator('#opening-cash').fill('200000')
    coach(page).get_by_role('button', name='Lanjut').click()
    coach_step(page, 'Selesai')
    page.locator('[data-tour="open-register-submit"]').click()
    page.get_by_test_id('coach-mark').get_by_role('dialog').wait_for(state='detached')

    # 5. Practice sale, voided at the end.
    open_guide(page, is_phone)
    page.get_by_role('button', name='Mulai latihan').click()
    coach_step(page, 'Ketuk menu yang dibeli')
    shot(page, f'{name}-g7-coach-tile')
    page.locator('[data-tour="product-tile"]').first.click()
    coach_step(page, 'Lanjut ke Bayar')
    if is_phone:
        page.locator('[data-tour="pay"]:visible').first.click()  # the cart bar opens the cart
        page.get_by_role('dialog').locator('[data-tour="pay"]').click()
    else:
        page.locator('[data-tour="pay"]:visible').click()
    coach_step(page, 'Terima pembayaran')
    page.get_by_role('button', name='Uang pas').click()
    shot(page, f'{name}-g8-coach-pay')
    page.locator('[data-tour="payment-confirm"]').click()
    coach_step(page, 'Struk siap')
    page.locator('[data-tour="new-sale"]').click()
    coach_step(page, 'Transaksi latihan selesai')
    shot(page, f'{name}-g9-practice-end')
    assert page.get_by_text('Bakso Pak Kumis siap jualan').count() == 0, 'no celebration during the tour'
    coach(page).get_by_role('button', name='Batalkan transaksi latihan').click()
    page.get_by_text(re.compile('Transaksi latihan .* dibatalkan')).wait_for()

    # 6. Everything done: celebration once, then Bantuan shows the guide done.
    page.get_by_text('Bakso Pak Kumis siap jualan').wait_for()
    shot(page, f'{name}-g10-ready')
    page.get_by_role('button', name='Mulai jualan').click()
    page.get_by_text('Bakso Pak Kumis siap jualan').wait_for(state='detached')
    assert page.get_by_role('button', name='Lanjutkan').count() == 0, 'no strip once done'
    page.goto(APP + '/bantuan')
    expect(page.get_by_role('region', name='Panduan mulai')).to_contain_text('Semua selesai')
    page.goto(APP + '/riwayat')
    shot(page, f'{name}-g11-history-void')
    page.get_by_text('Void', exact=True).and_(page.locator(':visible')).first.wait_for()
    ctx.close()


with sync_playwright() as p:
    browser = p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}))
    for name, (viewport, is_mobile) in [(n, v) for n, v in VIEWPORTS.items() if n in os.environ.get("ONLY", "phone tablet")]:
        run(browser, name, viewport, is_mobile)
        print(f'{name}: ok')
    browser.close()

if errors:
    print('ERRORS:', *errors, sep='\n  ')
    sys.exit(1)
print('v29 passed')
