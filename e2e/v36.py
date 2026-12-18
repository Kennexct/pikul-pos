"""v0.33 (ADR-041) Stok & HPP, against the Vercel output (scripts/vercel-local.mjs, DEV_MODE=1):
a new merchant adds "Telur" (2 pcs, Rp4.000) on Stok → a product "Telur Dadar" uses it in a recipe (HPP Rp2.000) →
two sales take the stock to 0 → still sold with a warning (default on) → setting off → the next tap is refused → opname counts 5 → Telur is back, the tile
shows "Sisa 4" and Laporan shows the Stok card. Phone and tablet.
Usage: python3 e2e/v36.py http://localhost:4173 OUT"""
import os
import re
import sys
import time

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from account import sign_up  # noqa: E402

BASE, OUT = sys.argv[1:3]
APP = BASE + '/app'
errors = []
VIEWPORTS = {'phone': ({'width': 390, 'height': 844}, True), 'tablet': ({'width': 1024, 'height': 1366}, False)}


def shot(page, name):
    page.wait_for_timeout(400)
    page.screenshot(path=f'{OUT}/{name}.png')


def open_register(page):
    page.goto(APP + '/kas')
    page.get_by_role('button', name='Buka kasir').first.click()
    page.get_by_role('dialog').get_by_role('button', name='Buka kasir').click()
    page.get_by_role('dialog').wait_for(state='detached')


def tile(page, product):
    return page.locator('[data-tour="product-tile"]', has_text=product).first


def sell(page, product, is_mobile):
    page.goto(APP + '/')
    tile(page, product).click()
    if is_mobile:
        page.get_by_role('button', name='Lihat pesanan').click()
    page.get_by_role('button', name='Bayar').click()
    page.get_by_role('button', name='Uang pas').click()
    page.get_by_role('button', name='Selesaikan pembayaran').click()
    page.get_by_text('Pembayaran berhasil').wait_for()
    page.get_by_role('button', name='Transaksi baru').click()


def run(browser, name, viewport, is_mobile):
    ctx = browser.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile, device_scale_factor=2)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    page.on('response', lambda r: r.status >= 500 and errors.append(f'{name}: {r.status} {r.url}'))
    page.goto(APP + '/')
    sign_up(page, f'stok-{name}-{int(time.time())}@warung.id', store=f'Warung Stok {name}')

    # 1. Stok: empty, then "Telur" with 2 pcs bought for Rp4.000.
    page.goto(APP + '/stok')
    page.get_by_text('Belum ada bahan').wait_for()
    shot(page, f'{name}-s1-stock-empty')
    page.get_by_role('button', name='Tambah bahan').first.click()
    sheet = page.get_by_role('dialog')
    sheet.locator('#stock-name').fill('Telur')
    sheet.locator('#stock-min').fill('1')
    sheet.locator('#stock-start').fill('2')
    sheet.locator('#stock-start-cost').fill('4000')
    shot(page, f'{name}-s2-item-sheet')
    sheet.get_by_role('button', name='Simpan bahan').click()
    sheet.wait_for(state='detached')
    page.get_by_role('button', name=re.compile('Telur')).first.wait_for()

    # 2. Produk: "Telur Dadar" Rp10.000 with a recipe of 1 Telur.
    page.goto(APP + '/produk')
    page.locator('[data-tour="add-product"]').first.click()
    page.locator('#product-name').fill('Telur Dadar')
    page.locator('#base-price').fill('10000')
    page.get_by_role('radiogroup', name='Cara melacak stok').get_by_role('radio', name='Resep').click()
    if page.get_by_role('combobox', name='Bahan 1').count() == 0:
        page.get_by_role('button', name='Tambah bahan').last.click()
    page.get_by_role('textbox', name='Jumlah Telur').fill('1')
    expect(page.get_by_text('HPP per porsi Rp2.000 · margin 80%')).to_be_visible()
    section = page.get_by_role('region', name='Stok & resep')
    section.scroll_into_view_if_needed()
    shot(page, f'{name}-s3-recipe')
    page.locator('[data-tour="product-save"]').last.click()
    page.get_by_role('dialog').wait_for(state='detached')

    # 3. Two sales take Telur to 0; by default (spec) the next sale still goes through, with a warning.
    open_register(page)
    page.goto(APP + '/')
    expect(tile(page, 'Telur Dadar')).to_contain_text('Sisa 2')
    sell(page, 'Telur Dadar', is_mobile)
    sell(page, 'Telur Dadar', is_mobile)
    expect(tile(page, 'Telur Dadar')).to_contain_text('Stok habis')
    shot(page, f'{name}-s4-kasir-stok-habis')
    tile(page, 'Telur Dadar').click()
    page.get_by_text('Stok Telur Dadar habis di catatan. Tetap dijual; cek stok nanti.').wait_for()
    shot(page, f'{name}-s4b-kasir-warning')
    page.goto(APP + '/')
    tile(page, 'Telur Dadar').wait_for()
    if is_mobile:
        page.get_by_role('button', name='Lihat pesanan').click()
    page.get_by_role('button', name='Bayar').click()
    page.get_by_role('button', name='Uang pas').click()
    page.get_by_role('button', name='Selesaikan pembayaran').click()
    page.get_by_text('Pembayaran berhasil').wait_for()
    page.get_by_role('button', name='Transaksi baru').click()

    # 4. Setting off: the Habis tile is refused.
    page.goto(APP + '/pengaturan?tab=modes')
    setting = page.get_by_role('switch', name=re.compile('Tetap bisa dijual saat habis'))
    setting.scroll_into_view_if_needed()
    assert setting.is_checked(), 'on by default'
    page.get_by_text('Tetap bisa dijual saat habis', exact=True).click()
    page.get_by_text('Menu yang stoknya habis tidak bisa dijual').first.wait_for()
    shot(page, f'{name}-s5-setting')
    page.goto(APP + '/')
    expect(tile(page, 'Telur Dadar')).to_contain_text('Habis')
    tile(page, 'Telur Dadar').click()
    page.get_by_text('Telur Dadar habis di stok. Tambah stok di Kelola → Stok.').wait_for()
    shot(page, f'{name}-s5b-kasir-blocked')
    if is_mobile:
        assert page.get_by_role('button', name='Lihat pesanan').count() == 0, 'nothing in the cart'

    # 5. Opname: counted 5 → Telur back in stock.
    page.goto(APP + '/stok')
    row = page.get_by_role('button', name=re.compile('Telur'))
    expect(row.first).to_contain_text('Habis')
    shot(page, f'{name}-s6-stock-out')
    page.get_by_role('button', name='Opname').click()
    sheet = page.get_by_role('dialog')
    sheet.get_by_role('textbox', name='Hitungan Telur').fill('5')
    expect(sheet).to_contain_text('1 bahan berubah')
    shot(page, f'{name}-s7-opname')
    sheet.get_by_role('button', name='Simpan opname').click()
    page.get_by_text('Opname tersimpan: 1 bahan berubah.').wait_for()
    sheet.wait_for(state='detached')
    expect(row.first).not_to_contain_text('Habis')
    shot(page, f'{name}-s8-stock-after')
    row.first.click()
    detail = page.get_by_role('dialog')
    expect(detail).to_contain_text('Riwayat stok')
    shot(page, f'{name}-s9-detail')
    page.keyboard.press('Escape')

    page.goto(APP + '/')
    expect(tile(page, 'Telur Dadar')).to_contain_text('Sisa 5')

    # 6. Laporan: the Stok card.
    page.goto(APP + '/laporan')
    card = page.get_by_text('Bahan terpakai (HPP)')
    card.scroll_into_view_if_needed()
    shot(page, f'{name}-s10-report')
    ctx.close()
    print(f'{name}: ok')


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    for name, (viewport, is_mobile) in VIEWPORTS.items():
        if len(sys.argv) > 3 and sys.argv[3] != name:
            continue
        try:
            run(browser, name, viewport, is_mobile)
        except Exception:
            for c in browser.contexts:
                for pg in c.pages:
                    pg.screenshot(path=f'{OUT}/{name}-FAIL.png')
            raise
    browser.close()

print('ERRORS:', '; '.join(errors) if errors else 'none')
sys.exit(1 if errors else 0)
