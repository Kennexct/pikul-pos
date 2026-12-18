"""v0.32 (ADR-040) features per plan, against the Vercel output (scripts/vercel-local.mjs, DEV_MODE=1, ADMIN_PASSWORD set):
admin opens Paket harga → "Fitur aplikasi per paket" → Ubah → turns Stok & HPP off for Uji coba → Simpan → still off after a
reload → a new merchant (trial) signs up and its access pass carries no `stock` → admin turns it on again → the merchant's
next pass (app reload) carries `stock`. Phone and tablet.
Usage: python3 e2e/v35.py http://localhost:4173 OUT ADMIN_PASSWORD"""
import base64
import json
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from account import sign_up  # noqa: E402

BASE, OUT, PASSWORD = sys.argv[1:4]
errors = []
VIEWPORTS = {'phone': ({'width': 390, 'height': 844}, True), 'tablet': ({'width': 1024, 'height': 1366}, False)}


def new_page(browser, name, viewport, is_mobile):
    ctx = browser.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile, device_scale_factor=2)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    page.on('response', lambda r: r.status >= 500 and errors.append(f'{name}: {r.status} {r.url}'))
    return page


def tab(page, label):
    page.get_by_role('button', name='Buka menu').or_(page.get_by_role('navigation', name='Menu konsol')).wait_for()
    menu = page.get_by_role('button', name='Buka menu')
    if menu.is_visible():
        menu.click()
    page.get_by_role('navigation', name='Menu konsol').get_by_role('button', name=re.compile(rf'^{re.escape(label)}( \d+)?$')).click()
    page.get_by_role('dialog', name='Menu konsol').wait_for(state='detached')


def features_section(page):
    return page.get_by_role('region', name='Fitur aplikasi per paket')


def set_trial_stock(page, on, name):
    section = features_section(page)
    section.scroll_into_view_if_needed()
    section.get_by_role('button', name='Ubah').click()
    trial = section.get_by_role('group', name=re.compile('^Uji coba'))
    switch = trial.get_by_role('switch', name=re.compile('Stok & HPP'))
    if switch.is_checked() != on:
        trial.get_by_text('Stok & HPP', exact=True).click()
    assert switch.is_checked() == on
    page.wait_for_timeout(300)
    section.screenshot(path=f'{OUT}/{name}-features-edit.png')
    section.get_by_role('button', name='Simpan').click()
    page.get_by_text('Fitur per paket tersimpan.').wait_for()


def pass_features(page):
    token = page.evaluate("localStorage.getItem('kk.pass')")
    assert token, 'merchant has a pass'
    payload = token.split('.')[1]
    payload += '=' * (-len(payload) % 4)
    return json.loads(base64.urlsafe_b64decode(payload)).get('features')


def run(browser, name, viewport, is_mobile):
    admin = new_page(browser, f'{name} admin', viewport, is_mobile)
    admin.goto(BASE + '/admin/')
    admin.locator('#admin-password').fill(PASSWORD)
    admin.get_by_role('button', name='Masuk').click()
    tab(admin, 'Paket harga')
    features_section(admin).wait_for()
    set_trial_stock(admin, False, name)
    admin.reload()
    tab(admin, 'Paket harga')
    trial = features_section(admin).get_by_role('group', name=re.compile('^Uji coba'))
    trial.get_by_role('switch', name=re.compile('Stok & HPP')).wait_for(state='attached')
    assert not trial.get_by_role('switch', name=re.compile('Stok & HPP')).is_checked(), 'off after reload'
    assert trial.get_by_role('switch', name=re.compile('Stok & HPP')).is_disabled(), 'read-only until Ubah'
    features_section(admin).screenshot(path=f'{OUT}/{name}-features-saved.png')

    shop = new_page(browser, f'{name} merchant', viewport, is_mobile)
    shop.goto(BASE + '/app/')
    sign_up(shop, f'fitur-{name}-{int(time.time())}@warung.id', store=f'Warung Fitur {name}')
    assert pass_features(shop) == [], f'trial pass without stock: {pass_features(shop)}'

    set_trial_stock(admin, True, f'{name}-on')
    shop.reload()
    shop.get_by_role('navigation').first.wait_for()
    for _ in range(30):
        if pass_features(shop) == ['stock']:
            break
        shop.wait_for_timeout(300)
    assert pass_features(shop) == ['stock'], f'refreshed pass carries stock: {pass_features(shop)}'
    print(f'{name}: ok')


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    for name, (viewport, is_mobile) in VIEWPORTS.items():
        run(browser, name, viewport, is_mobile)
    browser.close()

print('ERRORS:', '; '.join(errors) if errors else 'none')
sys.exit(1 if errors else 0)
