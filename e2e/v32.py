"""v0.28 (ADR-037) campaign results, against the Vercel output (scripts/vercel-local.mjs, DEV_MODE=1, ADMIN_PASSWORD set):
admin makes a live campaign (landing + first register opening) → a landing visitor sees it and clicks, another closes it
(one beacon each) → a merchant opens the register OFFLINE, sees the cached banner, closes it; nothing is sent until back
online, then the queued events go out → console: the campaign card shows views, clicks, CTR; "Lihat hasil" shows totals,
per day, per placement, per device and the CSV; then the campaign is deleted through the confirm sheet (v0.30). Phone and tablet.
Usage: python3 e2e/v32.py http://localhost:4173 OUT ADMIN_PASSWORD"""
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from account import sign_up  # noqa: E402
from sample_menu import add_sample_menu  # noqa: E402

BASE, OUT, PASSWORD = sys.argv[1:4]
errors = []
VIEWPORTS = {'phone': ({'width': 390, 'height': 844}, True), 'tablet': ({'width': 1024, 'height': 1366}, False)}
EVENTS = '/api/campaign-events'


def shot(page, name, full=False):
    page.wait_for_timeout(400)
    page.screenshot(path=f'{OUT}/{name}.png', full_page=full)


def new_page(browser, name, viewport, is_mobile):
    ctx = browser.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile, device_scale_factor=2)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    page.on('response', lambda r: r.status >= 400 and EVENTS in r.url and errors.append(f'{name}: {r.status} {r.url}'))
    page.on('response', lambda r: r.status >= 500 and errors.append(f'{name}: {r.status} {r.url}'))
    return page


def tab(page, label):
    page.get_by_role('button', name='Buka menu').or_(page.get_by_role('navigation', name='Menu konsol')).wait_for()
    menu = page.get_by_role('button', name='Buka menu')
    if menu.is_visible():
        menu.click()
    page.get_by_role('navigation', name='Menu konsol').get_by_role('button', name=re.compile(rf'^{re.escape(label)}( \d+)?$')).click()
    page.get_by_role('dialog', name='Menu konsol').wait_for(state='detached')


def admin_page(browser, name, viewport, is_mobile):
    page = new_page(browser, f'{name} admin', viewport, is_mobile)
    page.goto(BASE + '/admin/')
    page.locator('#admin-password').fill(PASSWORD)
    page.get_by_role('button', name='Masuk').click()
    tab(page, 'Kampanye')
    return page


def add_campaign(page, name, title):
    page.get_by_role('button', name=re.compile('Kampanye baru|Buat kampanye')).first.click()
    dialog = page.get_by_role('dialog')
    dialog.locator('#c-name').fill(f'Hasil {title}')
    dialog.locator('#c-title').fill(title)
    dialog.locator('#c-link').fill('/app/')
    dialog.locator('#c-start').fill(page.evaluate("(() => { const d = new Date(Date.now() - 300000 - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); })()"))
    for label in ('Halaman depan', 'Saat buka kasir pertama hari itu'):
        if not dialog.get_by_role('switch', name=re.compile(label)).is_checked():
            dialog.get_by_text(label, exact=True).click()
    if dialog.get_by_role('switch', name=re.compile('Aplikasi merchant')).is_checked():
        dialog.get_by_text('Aplikasi merchant', exact=True).click()
    dialog.get_by_role('button', name='Simpan kampanye').click()
    dialog.wait_for(state='detached')


def landing_visit(browser, name, viewport, is_mobile, title, click):
    page = new_page(browser, f'{name} landing', viewport, is_mobile)
    page.goto(BASE + '/')
    box = page.get_by_role('dialog', name=title)
    box.wait_for(timeout=10_000)
    page.wait_for_timeout(1_300)  # a view counts after a second on screen
    with page.expect_request(lambda r: EVENTS in r.url and r.method == 'POST') as req:
        if click:
            box.get_by_role('link').first.click()
        else:
            box.get_by_role('button', name='Tutup').click()
    assert req.value.url.endswith(EVENTS)  # a beacon: Playwright cannot read its body; the console totals below check it
    page.context.close()


def merchant_offline(browser, name, viewport, is_mobile, title):
    page = new_page(browser, f'{name} merchant', viewport, is_mobile)
    sent = []
    page.on('request', lambda r: EVENTS in r.url and sent.append(r))
    page.goto(BASE + '/app/#daftar')
    sign_up(page, f'hasil-{name}-{int(time.time())}@warung.id', store=f'Warung Hasil {name}')
    add_sample_menu(page)
    page.get_by_role('button', name='Kerupuk').first.wait_for()
    page.wait_for_timeout(2_500)  # the live register campaign is fetched and cached while online
    page.context.set_offline(True)
    page.get_by_role('button', name='Kerupuk').first.click()
    page.get_by_role('dialog').get_by_role('button', name='Buka kasir').click()
    banner = page.get_by_role('dialog', name=title)
    banner.wait_for(timeout=8_000)
    page.wait_for_timeout(1_300)
    shot(page, f'{name}-r1-offline-banner')
    banner.get_by_role('button', name='Tutup').first.click()
    banner.wait_for(state='detached')
    page.wait_for_timeout(4_000)
    assert not sent, 'nothing is sent while offline'
    queued = page.evaluate("""() => new Promise((ok) => { const r = indexedDB.open('kasirku'); r.onsuccess = () => {
        const tx = r.result.transaction('campaignEvents'); const q = tx.objectStore('campaignEvents').getAll(); q.onsuccess = () => ok(q.result.map((e) => e.kind)); }; })""")
    assert sorted(queued) == ['dismiss', 'impression'], queued
    with page.expect_response(lambda r: EVENTS in r.url and r.status == 200, timeout=20_000) as res:
        page.context.set_offline(False)  # the browser's own "online" event starts the background send
    assert res.value.json()['saved'] == 2, res.value.json()
    page.context.close()


def check_results(page, name, title):
    page.reload()
    tab(page, 'Kampanye')
    card = page.locator('li').filter(has=page.get_by_text(f'Hasil {title}', exact=True))
    card.get_by_text('Tayangan').first.wait_for()
    strip = card.inner_text()
    assert re.search(r'Tayangan\s+3\b', strip) and re.search(r'Klik\s+1\b', strip) and '33,3%' in strip, strip
    shot(page, f'{name}-a1-campaign-list', full=True)
    card.get_by_role('button', name='Lihat hasil').click()
    page.get_by_role('button', name='CSV per hari').wait_for()
    page.get_by_text('Per tempat tampil').wait_for()
    text = page.locator('main').inner_text()
    for needle in ('Halaman depan', 'Buka kasir (harian)', 'Ditutup tanpa klik', '33,3%'):
        assert needle in text, needle
    assert '@warung.id' not in text, 'no merchant is named'
    shot(page, f'{name}-a2-campaign-results', full=True)
    with page.expect_download() as dl:
        page.get_by_role('button', name='CSV per hari').click()
    path = dl.value.path()
    csv = open(path, encoding='utf-8-sig').read()
    assert csv.startswith('Tanggal,Tayangan,Klik,Ditutup') and ',3,1,' in csv, csv
    page.get_by_role('button', name='Kembali ke daftar kampanye').click()
    page.get_by_role('button', name='Kampanye baru').wait_for()


def delete_campaign(page, name, title):
    """v0.30: deleting asks in a ConfirmSheet (Batal left, Hapus kampanye right), not the browser's confirm."""
    page.get_by_role('button', name=f'Hapus Hasil {title}').click()
    dialog = page.get_by_role('dialog', name='Hapus kampanye?')
    dialog.wait_for()
    shot(page, f'{name}-a3-delete-confirm')
    dialog.get_by_role('button', name='Batal').click()
    dialog.wait_for(state='detached')
    page.get_by_role('button', name=f'Hapus Hasil {title}').click()
    page.get_by_role('dialog', name='Hapus kampanye?').get_by_role('button', name='Hapus kampanye').click()
    page.get_by_text('Kampanye dihapus.').wait_for()
    page.get_by_text(f'Hasil {title}', exact=True).wait_for(state='detached')


def run(p, name, viewport, is_mobile):
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
    title = f'Promo hasil {name} {int(time.time())}'
    admin = admin_page(browser, name, viewport, is_mobile)
    add_campaign(admin, name, title)
    landing_visit(browser, name, viewport, is_mobile, title, click=True)
    landing_visit(browser, name, viewport, is_mobile, title, click=False)
    merchant_offline(browser, name, viewport, is_mobile, title)
    check_results(admin, name, title)
    delete_campaign(admin, name, title)
    browser.close()


with sync_playwright() as p:
    for vp_name, (vp, mobile) in VIEWPORTS.items():
        run(p, vp_name, vp, mobile)

print('ERRORS:', errors or 'none')
sys.exit(1 if errors else 0)
