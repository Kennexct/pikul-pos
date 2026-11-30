"""v0.23 (ADR-029) sign-up confirms the email with a 6-digit code, against the Vercel output served by
scripts/vercel-local.mjs with DEV_MODE=1 DEV_EMAIL_CODES=1 (codes are printed to the API log):
form → "Lanjut, kirim kode ke email" → code step → wrong code refused → code from the log → first-time setup;
the same email again is refused before any code is sent. Phone and tablet.
Usage: python3 e2e/v27.py http://localhost:4173 OUT /tmp/api.log"""
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from account import PASSWORD  # noqa: E402

BASE, OUT, LOG = sys.argv[1:4]
errors = []
VIEWPORTS = {'phone': ({'width': 390, 'height': 844}, True), 'tablet': ({'width': 1024, 'height': 768}, False)}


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


def fill(page, email):
    page.goto(BASE + '/app/#daftar')
    page.get_by_role('heading', name='Daftar akun Pikul').wait_for()
    page.locator('#signup-ownerName').fill('Siti Aminah')
    page.locator('#signup-storeName').fill('Warung Siti')
    page.locator('#signup-phone').fill('0813 1111 2222')
    page.locator('#signup-city').fill('Yogyakarta')
    page.locator('#signup-email').fill(email)
    page.locator('#signup-password').fill(PASSWORD)
    page.get_by_role('button', name='Lanjut, kirim kode ke email').click()


def run(browser, name, viewport, is_mobile):
    ctx = browser.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    page.on('response', lambda r: r.status >= 500 and errors.append(f'{name}: {r.status} {r.url}'))
    email = f'otp-{name}-{int(time.time())}@warung.id'
    fill(page, email)
    page.locator('#signup-code').wait_for()
    page.get_by_text(f'Kami mengirim kode 6 angka ke {email}').wait_for()
    shot(page, f'{name}-o1-code-step')
    code = code_for(email)
    wrong = '000000' if code != '000000' else '111111'
    page.locator('#signup-code').fill(wrong)
    page.get_by_role('button', name='Verifikasi dan mulai 14 hari gratis').click()
    page.get_by_role('alert').filter(has_text='Kode salah').wait_for()
    shot(page, f'{name}-o2-wrong-code')
    page.locator('#signup-code').fill(code)
    page.get_by_role('button', name='Verifikasi dan mulai 14 hari gratis').click()
    page.get_by_text('Bahasa / Language').wait_for()
    shot(page, f'{name}-o3-verified')
    ctx.close()

    ctx = browser.new_context(locale='id-ID', viewport=viewport, is_mobile=is_mobile, has_touch=is_mobile)
    page = ctx.new_page()
    fill(page, email)
    page.get_by_role('alert').filter(has_text='Email ini sudah terdaftar').wait_for()
    assert page.locator('#signup-code').count() == 0, 'no code step for a taken email'
    ctx.close()


with sync_playwright() as p:
    browser = p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}))
    for name, (viewport, is_mobile) in VIEWPORTS.items():
        run(browser, name, viewport, is_mobile)
    browser.close()

print('ERRORS:', '; '.join(errors) if errors else 'none')
