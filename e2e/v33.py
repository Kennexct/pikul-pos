"""v0.30: clearer "Ubah harga" form. Kasir → Stok & harga → Ubah harga on the kopi menu (owner, no PIN set).
Kopi (variants): the save button stays off until a price changes; Americano up Rp2.000 shows "Sebelumnya … naik …";
a Latte promo above the normal price is flagged at the field and blocks the save; Rp20.000 with "7 hari" saves.
Cokelat (no variants): an empty normal price is flagged; Takeaway down shows "turun"; promo "Hari ini saja" saves.
Usage: python3 e2e/v33.py http://localhost:4173/app OUT   (build without VITE_PASS_PUBLIC_JWK, `npx vite preview`)"""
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
  const [products, audits] = await Promise.all([all('products'), all('auditEvents')]);
  const kopi = products.find((p) => p.name === 'Kopi');
  const cokelat = products.find((p) => p.name === 'Cokelat');
  const v = (n) => kopi.variants.find((x) => x.name === n);
  return {
    americano: v('Americano').price,
    latte_promo: kopi.promo && kopi.promo.variantPrices && kopi.promo.variantPrices[v('Latte').id],
    kopi_days: kopi.promo && [kopi.promo.startsOn, kopi.promo.endsOn],
    cokelat_promo: cokelat.promo && cokelat.promo.price,
    cokelat_days: cokelat.promo && [cokelat.promo.startsOn, cokelat.promo.endsOn],
    changes: audits.filter((a) => a.action === 'price_change').map((a) => a.payload.name),
  };
}"""


def shot(page, name):
    page.wait_for_timeout(450)
    page.screenshot(path=f'{OUT}/{name}.png')


def open_register(page):
    back = page.url
    page.goto(BASE + '/kas')
    page.get_by_role('button', name='Buka kasir').first.click()
    page.get_by_role('dialog').get_by_role('button', name='Buka kasir').click()
    page.get_by_role('dialog').wait_for(state='detached')
    page.goto(back)


def fill_rupiah(locator, value):
    locator.click()
    locator.fill(value)


def open_price_tab(page):
    page.get_by_role('button', name='Tandai stok habis').click()
    stock = page.get_by_role('dialog', name='Stok & harga')
    stock.get_by_role('radio', name='Ubah harga').click()
    return stock


def run(p, name, viewport, is_mobile):
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
    ctx = browser.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile, device_scale_factor=2)
    page = ctx.new_page()
    try:
        flow(page, name)
    except Exception:
        page.screenshot(path=f'{OUT}/{name}-FAILED.png')
        raise
    browser.close()


def flow(page, name):
    page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    page.on('console', lambda m: m.type == 'error' and errors.append(f'{name} console: {m.text}'))
    page.on('response', lambda r: r.status >= 400 and errors.append(f'{name}: {r.status} {r.url}'))

    page.goto(BASE + '/')
    skip_with_sample_menu(page, 'kopi')
    open_register(page)

    # 1. Price list: pencil per row.
    stock = open_price_tab(page)
    shot(page, f'{name}-q1-price-list')

    # 2. Kopi untouched: nothing to save yet.
    stock.get_by_role('button', name='Ubah harga Kopi').click()
    edit = page.get_by_role('dialog', name='Kopi')
    save = edit.get_by_role('button', name='Simpan harga')
    expect(edit.get_by_text('Belum ada perubahan')).to_be_visible()
    expect(save).to_be_disabled()
    shot(page, f'{name}-q2-untouched')

    # 3. Americano up, Latte promo too high → flagged, save off.
    fill_rupiah(edit.get_by_label('Americano', exact=True), '20000')
    expect(edit.get_by_text(re.compile(r'Sebelumnya Rp\s?18\.000'))).to_be_visible()
    expect(edit.get_by_text(re.compile(r'naik Rp\s?2\.000 \(\+11%\)'))).to_be_visible()
    edit.get_by_role('button', name='Atur harga promo Latte').click()
    fill_rupiah(edit.locator('[id^="promo-"]').first, '30000')
    expect(edit.get_by_text('Harus lebih rendah dari harga normal.', exact=True)).to_be_visible()
    expect(edit.locator('[id^="promo-"][aria-invalid="true"]')).to_have_count(1)
    expect(save).to_be_disabled()
    shot(page, f'{name}-q3-promo-too-high')

    # 4. Latte promo Rp20.000 for 7 days → saves.
    fill_rupiah(edit.locator('input[id^="promo-"]').first, '20000')
    expect(edit.get_by_text('Hemat 20%')).to_be_visible()
    edit.get_by_role('button', name='7 hari').click()
    expect(edit.get_by_role('button', name='7 hari')).to_have_attribute('aria-pressed', 'true')
    expect(edit.get_by_text(re.compile('^3 harga berubah'))).to_be_visible()
    shot(page, f'{name}-q4-ready')
    save.click()
    page.get_by_text('Harga baru berlaku untuk pesanan berikutnya').wait_for()
    edit.wait_for(state='detached')

    # 5. Cokelat (no variants): empty price flagged, Takeaway down, promo today only.
    stock.get_by_role('button', name='Ubah harga Cokelat').click()
    edit = page.get_by_role('dialog', name='Cokelat')
    save = edit.get_by_role('button', name='Simpan harga')
    edit.locator('#edit-base-price').fill('')
    expect(edit.get_by_text('Isi harga lebih dari Rp0.')).to_be_visible()
    expect(save).to_be_disabled()
    fill_rupiah(edit.locator('#edit-base-price'), '22000')
    fill_rupiah(edit.get_by_label(re.compile('^Harga Takeaway')), '22500')
    expect(edit.get_by_text(re.compile(r'turun Rp\s?500'))).to_be_visible()
    edit.get_by_text('Harga promo', exact=True).click()
    expect(edit.get_by_text('Isi harga promo, atau matikan Harga promo.')).to_be_visible()
    fill_rupiah(edit.locator('#promo-price'), '18000')
    edit.get_by_role('button', name='Hari ini saja').click()
    shot(page, f'{name}-q5-no-variants')
    save.click()
    page.get_by_text('Harga baru berlaku untuk pesanan berikutnya').wait_for()

    result = page.evaluate(READ_DB)
    for _ in range(10):  # the audit row lands just after the product row
        if len(result['changes']) == 2:
            break
        page.wait_for_timeout(300)
        result = page.evaluate(READ_DB)
    print(name, result)
    days = result['kopi_days']
    ok = (
        result['americano'] == 20000 and result['latte_promo'] == 20000 and days[0] and days[1] and days[0] < days[1]
        and result['cokelat_promo'] == 18000 and result['cokelat_days'][0] == result['cokelat_days'][1] and sorted(result['changes']) == ['Cokelat', 'Kopi']
    )
    if not ok:
        errors.append(f'{name}: saved prices wrong: {result}')


with sync_playwright() as p:
    for vp_name, (vp, mobile) in VIEWPORTS.items():
        run(p, vp_name, vp, mobile)

print('ERRORS:', errors or 'none')
sys.exit(1 if errors else 0)
