"""v0.27 (ADR-035, ADR-036): saved promos, promo price, price change from the cashier, per-item discount, receipt.
Owner sets a PIN, adds cashier Dika and a saved item promo "Member 10%" in Pengaturan → Diskon & promo, puts Mie Ayam on
promo from Kasir → Stok & harga → Ubah harga. As Dika: Ubah harga asks the owner PIN once, then Bakso Urat goes up.
Sale: Mie Ayam on promo, Bakso Urat with "Member", Kerupuk free (over the cashier limit → owner PIN). The receipt shows
the normal price with a "Promo" saving line, the item discount lines and "Anda hemat"; the audit log holds both approvals.
Usage: python3 e2e/v31.py http://localhost:4173/app OUT   (build without VITE_PASS_PUBLIC_JWK, `npx vite preview`)"""
import os
import re
import sys

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sample_menu import skip_with_sample_menu  # noqa: E402

BASE, OUT = sys.argv[1:3]
VIEWPORTS = {'phone': ({'width': 390, 'height': 844}, True), 'tablet': ({'width': 1180, 'height': 820}, False)}
errors = []
os.makedirs(OUT, exist_ok=True)

READ_DB = """async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('kasirku'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const all = (name) => new Promise((res, rej) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const [audits, members, orders, products] = await Promise.all([all('auditEvents'), all('storeMembers'), all('orders'), all('products')]);
  const owner = members.find((m) => m.role === 'owner');
  const dika = members.find((m) => m.displayName === 'Dika');
  const order = orders.find((o) => o.status === 'paid');
  const byName = (n) => order.items.find((i) => i.nameSnapshot === n);
  const changes = audits.filter((a) => a.action === 'price_change');
  const overrides = audits.filter((a) => a.action === 'discount_override');
  return {
    mie: byName('Mie Ayam') && { unitPrice: byName('Mie Ayam').unitPrice, promoFrom: byName('Mie Ayam').promoFrom, qty: byName('Mie Ayam').qty },
    bakso: byName('Bakso Urat') && { unitPrice: byName('Bakso Urat').unitPrice, discount: byName('Bakso Urat').discount && byName('Bakso Urat').discount.name },
    kerupuk: byName('Kerupuk') && { discount: byName('Kerupuk').discount && byName('Kerupuk').discount.name, approved: byName('Kerupuk').discount && byName('Kerupuk').discount.approvedById === owner.id },
    totals: order.totals,
    sale_by_dika: order.cashierId === dika.id,
    price_changes: changes.map((a) => ({ name: a.payload.name, by_dika: a.actorId === dika.id, approved_by_owner: a.payload.approvedById === owner.id })),
    item_override: overrides.some((a) => a.payload.itemName === 'Kerupuk' && a.payload.approvedById === owner.id),
    mie_promo: products.find((p) => p.name === 'Mie Ayam').promo,
    bakso_price: products.find((p) => p.name === 'Bakso Urat').basePrice,
  };
}"""


def shot(page, name):
    page.wait_for_timeout(450)
    page.screenshot(path=f'{OUT}/{name}.png')


def enter_pin(page, label, pin):
    pad = page.get_by_role('group', name=label)
    for digit in pin:
        pad.get_by_role('button', name=digit, exact=True).click()
    pad.get_by_role('button', name='OK').click()


def maybe_pin(page):
    """Enter the owner PIN when the page shows the PIN gate (a reload re-locks owner mode)."""
    pad = page.get_by_role('group', name='PIN pemilik')
    try:
        pad.wait_for(timeout=2500)
    except Exception:  # noqa: BLE001 - no gate on this page
        return
    enter_pin(page, 'PIN pemilik', '1234')


def open_register(page):
    back = page.url
    page.goto(BASE + '/kas')
    page.get_by_role('button', name='Buka kasir').first.click()
    page.get_by_role('dialog').get_by_role('button', name='Buka kasir').click()
    page.get_by_role('dialog').wait_for(state='detached')
    page.goto(back)


def sheet(page, title):
    return page.get_by_role('dialog', name=title)


def fill_rupiah(locator, value):
    locator.click()
    locator.fill(value)


def run(p, name, viewport, is_mobile):
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
    ctx = browser.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile, device_scale_factor=2)
    page = ctx.new_page()
    try:
        flow(page, name, is_mobile)
    except Exception:
        page.screenshot(path=f'{OUT}/{name}-FAILED.png')
        raise
    browser.close()


def flow(page, name, is_mobile):
    page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    page.on('console', lambda m: m.type == 'error' and errors.append(f'{name} console: {m.text}'))
    page.on('response', lambda r: r.status >= 400 and errors.append(f'{name}: {r.status} {r.url}'))

    # 1. Owner PIN + cashier Dika.
    page.goto(BASE + '/pengaturan?tab=staff')
    skip_with_sample_menu(page)
    page.get_by_role('navigation').first.wait_for()
    open_register(page)
    page.goto(BASE + '/pengaturan?tab=staff')
    page.locator('#owner-pin-new').fill('1234')
    page.locator('#owner-pin-confirm').fill('1234')
    page.get_by_role('button', name='Aktifkan PIN').click()
    page.get_by_role('button', name='Sudah saya catat').click()
    page.get_by_role('radiogroup', name='Aturan ubah harga').wait_for()
    page.locator('#cashier-name').fill('Dika')
    page.locator('#cashier-pin').fill('5678')
    page.get_by_role('button', name='Tambah', exact=True).click()
    page.get_by_text('Dika ditambahkan').wait_for()

    # 2. Pengaturan → Diskon & promo: a saved item promo.
    page.get_by_role('tab', name='Diskon & promo').click()
    page.get_by_role('button', name='Tambah promo').click()
    form = sheet(page, 'Tambah promo')
    form.locator('#promo-name').fill('Member')
    form.locator('#promo-value').fill('10')
    shot(page, f'{name}-p1-add-saved-promo')
    form.get_by_role('button', name='Simpan promo').click()
    page.get_by_text('Promo disimpan').wait_for()

    # 3. Kasir → Stok & harga → Ubah harga: owner (unlocked) puts Mie Ayam on promo straight away.
    page.get_by_role('link', name=re.compile('^Kasir')).first.click()
    page.get_by_role('button', name='Tandai stok habis').click()
    stock = sheet(page, 'Stok & harga')
    stock.get_by_role('radio', name='Ubah harga').click()
    stock.get_by_role('button', name='Ubah harga Mie Ayam').click()
    edit = sheet(page, 'Mie Ayam')
    edit.get_by_text('Harga promo', exact=True).click()
    fill_rupiah(edit.locator('#promo-price'), '10000')
    expect(edit.get_by_text(re.compile('Hemat 23% dari Rp'))).to_be_visible()
    shot(page, f'{name}-p2-price-edit-promo')
    edit.get_by_role('button', name='Simpan harga').click()
    page.get_by_text('Harga baru berlaku untuk pesanan berikutnya').wait_for()
    shot(page, f'{name}-p3-price-list')
    page.keyboard.press('Escape')
    stock.wait_for(state='hidden')
    tile = page.get_by_role('button', name=re.compile('^Mie Ayam'))
    expect(tile).to_contain_text('Promo')
    expect(tile.locator('s')).to_contain_text('13.000')
    shot(page, f'{name}-p4-promo-tile')

    # 4. Switch to Dika: Ubah harga asks the owner PIN once for the sheet.
    if is_mobile:
        page.get_by_role('link', name='Akun', exact=True).click()
        page.get_by_role('button', name='Ganti kasir').click()
    else:
        page.get_by_role('button', name=re.compile('^Akun')).click()
    page.get_by_role('dialog').get_by_role('button', name=re.compile('Dika')).click()
    enter_pin(page, 'PIN Dika', '5678')
    page.get_by_role('dialog').wait_for(state='detached')
    page.goto(BASE + '/')
    page.get_by_role('button', name='Tandai stok habis').click()
    stock = sheet(page, 'Stok & harga')
    stock.get_by_role('radio', name='Ubah harga').click()
    expect(stock.get_by_text('Butuh PIN pemilik untuk mengubah harga.')).to_be_visible()
    shot(page, f'{name}-p5-locked-price-tab')
    stock.get_by_role('button', name='Ubah harga Bakso Urat').click()
    enter_pin(page, 'PIN pemilik', '1234')
    edit = sheet(page, 'Bakso Urat')
    fill_rupiah(edit.locator('#edit-base-price'), '16000')
    edit.get_by_role('button', name='Simpan harga').click()
    page.get_by_text('Harga baru berlaku untuk pesanan berikutnya').wait_for()
    expect(stock.get_by_text('Butuh PIN pemilik untuk mengubah harga.')).to_have_count(0)
    page.keyboard.press('Escape')
    stock.wait_for(state='hidden')

    # 5. Sale as Dika: promo item, item discount from the saved promo, free item over the limit (owner PIN).
    page.get_by_role('button', name=re.compile('^Mie Ayam')).click()
    opt = sheet(page, 'Mie Ayam')
    expect(opt.get_by_role('button', name=re.compile('^Tambah ke pesanan'))).to_contain_text('10.000')
    opt.get_by_role('button', name=re.compile('^Tambah ke pesanan')).click()
    page.get_by_role('button', name=re.compile('^Bakso Urat')).click()
    sheet(page, 'Bakso Urat').get_by_role('button', name=re.compile('^Tambah ke pesanan')).click()
    page.get_by_role('button', name=re.compile('^Kerupuk')).click()
    if is_mobile:
        page.get_by_role('button', name='Lihat pesanan').click()
    page.get_by_role('button', name='Diskon Bakso Urat').locator('visible=true').click()
    disc = sheet(page, 'Diskon item')
    disc.get_by_role('button', name=re.compile('^Member')).click()
    page.get_by_role('button', name='Diskon Kerupuk').locator('visible=true').click()
    disc = sheet(page, 'Diskon item')
    disc.locator('#discount-value').fill('100')
    assert disc.get_by_role('button', name='50%').count() == 0  # no quick buttons (Kenny, 2026-12-02)
    shot(page, f'{name}-p6-item-discount-sheet')
    disc.get_by_role('button', name='Setujui dengan PIN pemilik').click()
    enter_pin(page, 'PIN pemilik', '1234')
    page.get_by_role('group', name='PIN pemilik').wait_for(state='detached')
    cart = page.get_by_role('dialog', name='Pesanan baru') if is_mobile else page.get_by_role('complementary', name='Keranjang')
    cart.get_by_text('Promo "Member" · −Rp1.600').wait_for()
    cart.get_by_text('Hemat promo').wait_for()
    shot(page, f'{name}-p7-cart')
    page.get_by_role('button', name=re.compile('^Bayar')).locator('visible=true').click()
    page.get_by_role('button', name='Uang pas').click()
    page.get_by_role('button', name='Selesaikan pembayaran').click()
    receipt = page.locator('.receipt')
    receipt.wait_for()
    expect(receipt).to_contain_text(re.compile(r'1 × Rp\s?13\.000'))
    expect(receipt).to_contain_text(re.compile(r'Promo\s*-Rp\s?3\.000'))
    expect(receipt).to_contain_text('Promo "Member" 10%')
    expect(receipt).to_contain_text('Gratis')
    expect(receipt).to_contain_text('Diskon item')
    expect(receipt).to_contain_text('Anda hemat')
    shot(page, f'{name}-p8-receipt')
    page.get_by_role('button', name='Transaksi baru').click()

    db = page.evaluate(READ_DB)
    assert db['mie'] == {'unitPrice': 10_000, 'promoFrom': 13_000, 'qty': 1}, db
    assert db['bakso'] == {'unitPrice': 16_000, 'discount': 'Member'}, db
    assert db['kerupuk'] == {'discount': 'Gratis', 'approved': True}, db
    assert db['totals']['itemDiscountTotal'] == 3_600 and db['totals']['grandTotal'] == 24_400, db['totals']
    assert db['sale_by_dika'], db
    assert {'name': 'Bakso Urat', 'by_dika': True, 'approved_by_owner': True} in db['price_changes'], db
    assert db['item_override'], db
    assert db['mie_promo'] == {'price': 10_000}, db
    assert db['bakso_price'] == 16_000, db

    # 6. Owner sees the promo list and the Laporan card.
    page.goto(BASE + '/pengaturan?tab=discounts')
    enter_pin(page, 'PIN pemilik', '1234')
    page.get_by_text('Menu dengan harga promo').wait_for()
    page.get_by_text('tanpa batas waktu').wait_for()
    shot(page, f'{name}-p9-settings-discounts')
    page.goto(BASE + '/laporan')
    enter_pin(page, 'PIN pemilik', '1234')
    page.get_by_role('heading', name='Promo & diskon').wait_for()
    page.get_by_role('heading', name='Promo & diskon').scroll_into_view_if_needed()
    shot(page, f'{name}-p10-report-promo')

    # 7. Feedback round 2: settings locked until "Ubah", small receipt actions in Riwayat, pencil on product rows.
    page.goto(BASE + '/pengaturan?tab=store')
    maybe_pin(page)
    assert page.get_by_label('Nama toko').is_disabled(), 'shop profile is locked'
    shot(page, f'{name}-p11-settings-locked')
    page.get_by_role('button', name='Ubah Profil toko').click()
    assert page.get_by_label('Nama toko').is_enabled(), 'Ubah unlocks the shop profile'
    page.get_by_role('button', name='Selesai mengubah Profil toko').click()
    assert page.get_by_label('Nama toko').is_disabled(), 'Selesai locks it again'
    page.goto(BASE + '/riwayat')
    maybe_pin(page)
    page.get_by_role('button', name=re.compile('INV-')).locator('visible=true').first.click()
    detail = page.get_by_role('dialog').last
    detail.get_by_role('button', name='Cetak ulang').wait_for()
    shot(page, f'{name}-p12-history-receipt')
    page.keyboard.press('Escape')
    page.goto(BASE + '/produk')
    maybe_pin(page)
    page.get_by_role('button', name=re.compile('Mie Ayam')).first.wait_for()
    shot(page, f'{name}-p13-products-pencil')


with sync_playwright() as p:
    for vp_name, (vp, mobile) in VIEWPORTS.items():
        if len(sys.argv) > 3 and sys.argv[3] != vp_name:
            continue
        run(p, vp_name, vp, mobile)

print('ERRORS:', errors or 'none')
