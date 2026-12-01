"""v0.26 (ADR-034) first-run tutorial, against the Vercel output served by scripts/vercel-local.mjs with
DEV_MODE=1 (no email codes): sign-up → register → the first-run tutorial starts by itself and chains the four tours
(add product, QRIS, open register, practice sale that never saves an order) → once only → replay from Bantuan. Phone and tablet.
Usage: python3 e2e/v30.py http://localhost:4173 OUT"""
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
COUNT_ORDERS = """async () => {
  const db = await new Promise((ok, fail) => { const r = indexedDB.open('kasirku'); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
  const n = await new Promise((ok) => { const r = db.transaction('orders').objectStore('orders').count(); r.onsuccess = () => ok(r.result); });
  db.close();
  return n;
}"""
os.makedirs(OUT, exist_ok=True)


def shot(page, name):
    page.wait_for_timeout(450)
    page.screenshot(path=f'{OUT}/{name}.png')


def coach(page):
    return page.get_by_test_id('coach-mark').get_by_role('dialog')


def coach_step(page, text):
    expect(coach(page)).to_contain_text(text, timeout=10_000)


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
    assert page.get_by_test_id('coach-mark').count() == 0, 'tutorial waits for the data notice'
    got_it.click()

    # 1. The tutorial starts by itself on Produk: no welcome sheet, no checklist.
    coach_step(page, 'Mulai dari sini')
    assert '/produk' in page.url, page.url
    expect(coach(page)).to_contain_text('Tambah produk pertama')
    expect(coach(page)).to_contain_text('1 dari 4')
    shot(page, f'{name}-g1-coach-add-product')
    page.locator('[data-tour="add-product"]').click()
    coach_step(page, 'Nama produk')
    page.locator('#product-name').fill('Bakso Urat')
    coach(page).get_by_role('button', name='Lanjut').click()
    coach_step(page, 'Harga jual')
    page.locator('#base-price').fill('15000')
    shot(page, f'{name}-g2-coach-price')
    coach(page).get_by_role('button', name='Lanjut').click()
    coach_step(page, 'Simpan')
    page.locator('[data-tour="product-save"]').last.click()

    # 2. Straight on to payments (the next tour opens its page).
    coach_step(page, 'Gambar QRIS toko')
    assert 'tab=payments' in page.url, page.url
    shot(page, f'{name}-g3-coach-qris')
    page.locator('input[type="file"]').first.set_input_files(QRIS)
    page.get_by_text('Gambar QRIS disimpan').wait_for()
    coach(page).get_by_role('button', name='Lanjut').click()
    coach_step(page, 'Cara bayar lain')
    coach(page).get_by_role('button', name='Lanjut').click()

    # 3. Open the register.
    coach_step(page, 'Buka kasir hari ini')
    page.locator('[data-tour="open-register"]').click()
    coach_step(page, 'Modal awal')
    page.locator('#opening-cash').fill('200000')
    coach(page).get_by_role('button', name='Lanjut').click()
    coach_step(page, 'Selesai')
    page.locator('[data-tour="open-register-submit"]').click()

    # 4. Practice sale, voided at the end.
    coach_step(page, 'Ketuk menu yang dibeli')
    shot(page, f'{name}-g4-coach-tile')
    page.locator('[data-tour="product-tile"]').first.click()
    coach_step(page, 'Lanjut ke Bayar')
    if is_phone:
        page.locator('[data-tour="pay"]:visible').first.click()  # the cart bar opens the cart
        page.get_by_role('dialog').locator('[data-tour="pay"]').click()
    else:
        page.locator('[data-tour="pay"]:visible').click()
    coach_step(page, 'Terima pembayaran')
    page.get_by_role('button', name='Uang pas').click()
    shot(page, f'{name}-g5-coach-pay')
    page.locator('[data-tour="payment-confirm"]').click()  # practice: the tap is shown, never acted on
    coach_step(page, 'Latihan selesai')
    shot(page, f'{name}-g6-practice-end')
    assert page.get_by_text('Pembayaran berhasil').count() == 0, 'practice never pays'
    coach(page).get_by_role('button', name='Selesai').click()
    coach(page).wait_for(state='detached')
    page.wait_for_timeout(600)
    assert page.locator('[aria-modal="true"]').count() == 0, 'pop-ups closed after practice'
    assert page.evaluate(COUNT_ORDERS) == 0, 'no order saved by the practice'

    # 5. Never again by itself; replay one tour from Bantuan, and "Lewati" stops it.
    page.reload()
    page.get_by_role('navigation').first.wait_for()
    page.wait_for_timeout(1500)
    assert page.get_by_test_id('coach-mark').count() == 0, 'tutorial starts only once'
    page.goto(APP + '/bantuan')
    region = page.get_by_role('region', name='Tutorial')
    expect(region).to_contain_text('Ulangi tutorial')
    shot(page, f'{name}-g7-help')
    region.get_by_role('button', name='Buka kasir').click()
    coach_step(page, 'Buka kasir hari ini')
    coach(page).get_by_role('button', name='Lewati').click()
    coach(page).wait_for(state='detached')
    page.goto(APP + '/riwayat')
    shot(page, f'{name}-g8-history-empty')
    assert page.evaluate(COUNT_ORDERS) == 0, 'still no orders'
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
print('v30 passed')
