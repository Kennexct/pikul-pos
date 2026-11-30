"""v0.24 (ADR-030) sign-up in steps, against the Vercel output served by scripts/vercel-local.mjs with
DEV_MODE=1 DEV_EMAIL_CODES=1 ADMIN_PASSWORD=… (codes are printed to the API log):
1 name + email → 2 code (checks itself at the 6th digit) → tab closed and reopened: back on 3 → shop, WhatsApp,
address, password → first-time setup → Settings → Profil toko shows the sign-up phone and address.
Admin: trial length 7 days (sign-up page follows), edit email + WhatsApp, set one merchant's trial end. Phone and tablet.
Usage: python3 e2e/v28.py http://localhost:4173 OUT /tmp/api.log ADMIN_PASSWORD"""
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from account import PASSWORD, sign_in, sign_up_details  # noqa: E402

BASE, OUT, LOG, ADMIN_PASSWORD = sys.argv[1:5]
errors = []
VIEWPORTS = {'phone': ({'width': 390, 'height': 844}, True), 'tablet': ({'width': 1024, 'height': 768}, False)}
ADDRESS = 'Jl. Melati No. 5, Depok'


def shot(page, name):
    page.wait_for_timeout(400)
    page.screenshot(path=f'{OUT}/{name}.png')


def code_for(email):
    for _ in range(50):
        found = re.findall(rf'signup code for {re.escape(email)}: (\d{{6}})', open(LOG).read())
        if found:
            return found[-1]
        time.sleep(0.1)
    raise AssertionError(f'no sign-up code in the log for {email}')


def new_context(browser, name, viewport, is_mobile):
    ctx = browser.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile, device_scale_factor=2)
    ctx.on('page', lambda p: (p.on('pageerror', lambda e: errors.append(f'{name}: {e}')), p.on('response', lambda r: r.status >= 500 and errors.append(f'{name}: {r.status} {r.url}'))))
    return ctx


def admin_page(ctx):
    page = ctx.new_page()
    page.goto(BASE + '/admin/')
    page.locator('#admin-password').fill(ADMIN_PASSWORD)
    page.get_by_role('button', name='Masuk').click()
    menu = page.get_by_role('button', name='Buka menu')
    menu.or_(page.get_by_role('navigation', name='Menu konsol')).wait_for()
    return page


def open_section(page, label):
    menu = page.get_by_role('button', name='Buka menu')
    if menu.is_visible():
        menu.click()
    page.get_by_role('navigation', name='Menu konsol').get_by_role('button', name=re.compile(rf'^{label}( \d+)?$')).click()


def set_trial(page, days):
    open_section(page, 'Paket harga')
    card = page.get_by_role('region', name='Masa coba gratis')
    card.get_by_role('button', name='Ubah').click()
    card.locator('#trial-days').fill(str(days))
    return card


def merchant(browser, name, viewport, is_mobile, email):
    ctx = new_context(browser, name, viewport, is_mobile)
    page = ctx.new_page()
    page.goto(BASE + '/app/#daftar')
    page.get_by_text('Langkah 1 dari 3').wait_for()
    page.get_by_text('Akun baru langsung dapat 7 hari gratis').wait_for()  # admin set 7 days
    page.locator('#signup-ownerName').fill('Siti Aminah')
    page.locator('#signup-email').fill(email)
    shot(page, f'{name}-s1-start')
    page.get_by_role('button', name='Kirim kode verifikasi').click()
    page.get_by_text(f'Kode 6 angka sudah dikirim ke {email}').wait_for()
    page.get_by_text('Langkah 2 dari 3').wait_for()
    code = code_for(email)
    wrong = '000000' if code != '000000' else '111111'
    page.locator('#signup-code').fill(wrong)  # checks itself
    page.get_by_role('alert').filter(has_text='Kode salah').wait_for()
    assert page.locator('#signup-code').input_value() == '', 'a wrong code is cleared'
    shot(page, f'{name}-s2-code')
    page.locator('#signup-code').fill(code)
    page.locator('#signup-storeName').wait_for()
    page.close()

    # The merchant closed the tab after the code: a new tab picks up on step 3.
    page = ctx.new_page()
    page.goto(BASE + '/app/')
    page.get_by_text('Langkah 3 dari 3').wait_for()
    page.get_by_text(f'{email} terverifikasi').wait_for()
    page.locator('#signup-storeName').fill('Warung Siti')
    page.locator('#signup-phone').fill('0813 1111 2222')
    page.locator('#signup-address').fill(ADDRESS)
    page.locator('#signup-password').fill(PASSWORD)
    page.get_by_role('button', name='Buat akun, mulai 7 hari gratis').scroll_into_view_if_needed()
    shot(page, f'{name}-s3-details')
    sign_up_details(page, store='Warung Siti', phone='0813 1111 2222', address=ADDRESS)
    page.get_by_text('Bahasa / Language').wait_for()
    page.get_by_role('button', name='Lewati', exact=True).click()
    page.get_by_role('navigation').first.wait_for()
    page.goto(BASE + '/app/pengaturan?tab=store')
    got_it = page.get_by_role('button', name='Mengerti')
    try:
        got_it.wait_for(timeout=3000)
        got_it.click()
    except Exception:  # noqa: BLE001 - the notice is shown once per device
        pass
    page.get_by_label('Nama toko').scroll_into_view_if_needed()
    assert page.get_by_label('No. HP / WhatsApp').input_value() == '0813 1111 2222', 'sign-up phone in Profil toko'
    assert page.get_by_label('Alamat').input_value() == ADDRESS, 'sign-up address in Profil toko'
    shot(page, f'{name}-s4-shop-profile')
    ctx.close()


def admin(browser, name, viewport, is_mobile, email, new_email):
    ctx = new_context(browser, f'{name} admin', viewport, is_mobile)
    page = admin_page(ctx)
    open_section(page, 'Merchant')
    page.get_by_role('searchbox').fill(email)
    page.wait_for_timeout(600)
    page.get_by_role('button', name=re.compile('Warung Siti')).first.click()
    sheet = page.get_by_role('dialog')
    region = sheet.get_by_role('region', name='Profil toko')
    region.wait_for()
    assert ADDRESS in region.inner_text(), 'admin sees the sign-up address'
    region.get_by_role('button', name='Ubah email & WhatsApp').click()
    sheet.locator('#contact-email').fill(new_email)
    sheet.locator('#contact-phone').fill('0857 2222 3333')
    sheet.get_by_text('Merchant masuk dengan email baru ini').wait_for()
    shot(page, f'{name}-a2-edit-contact')
    sheet.get_by_role('button', name='Simpan kontak').click()
    region.wait_for()
    for text in (new_email, '+62 857-2222-3333'):
        assert text in region.inner_text(), f'profile shows {text}'
    sheet.get_by_role('button', name='Ubah masa coba').click()
    sheet.get_by_role('button', name='Atur tanggal berakhir').click()
    sheet.locator('#grant-ends').fill(time.strftime('%Y-%m-%d', time.localtime(time.time() + 3 * 86400)))
    sheet.locator('#grant-reason').fill('Coba 3 hari saja')
    shot(page, f'{name}-a3-trial-end')
    sheet.get_by_role('button', name='Simpan masa coba').click()
    sheet.get_by_text('Perubahan masa coba').wait_for()
    assert 'Coba 3 hari saja' in sheet.inner_text()
    ctx.close()

    ctx = new_context(browser, f'{name} new email', viewport, is_mobile)
    page = ctx.new_page()
    page.goto(BASE + '/app/#masuk')
    sign_in(page, new_email)
    page.get_by_text('Bahasa / Language').or_(page.get_by_role('navigation').first).first.wait_for()
    ctx.close()


with sync_playwright() as p:
    browser = p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}))
    ctx = new_context(browser, 'setup', *VIEWPORTS['tablet'])
    page = admin_page(ctx)
    card = set_trial(page, 7)
    shot(page, 'tablet-a1-trial-setting')
    card.get_by_role('button', name='Simpan').click()
    card.get_by_text('7 hari untuk setiap pendaftar baru').wait_for()
    ctx.close()
    ctx = new_context(browser, 'setup', *VIEWPORTS['phone'])
    page = admin_page(ctx)
    set_trial(page, 7)
    shot(page, 'phone-a1-trial-setting')
    ctx.close()
    time.sleep(1)
    for name, (viewport, is_mobile) in VIEWPORTS.items():
        stamp = int(time.time() * 1000)
        merchant(browser, name, viewport, is_mobile, f'siti-{name}-{stamp}@warung.id')
        admin(browser, name, viewport, is_mobile, f'siti-{name}-{stamp}@warung.id', f'baru-{name}-{stamp}@warung.id')
        print(f'{name}: ok')
    browser.close()

if errors:
    print('ERRORS:', *errors, sep='\n  ')
    sys.exit(1)
print('v28 passed')
