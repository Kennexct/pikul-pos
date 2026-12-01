"""Merchant sign-up / sign-in helpers for e2e flows (ADR-023 email + password; ADR-030 sign-up in steps)."""

PASSWORD = 'rahasia-pikul-1'


def sign_up_start(page, email, owner='Budi Santoso', code_for=None):
    """Step 1 (name + email), and step 2 when the server mails codes (`code_for(email)` reads it from the API log)."""
    if page.get_by_role('radio', name='Daftar').get_attribute('aria-checked') != 'true':
        page.get_by_role('radio', name='Daftar').click()
    page.locator('#signup-ownerName').fill(owner)
    page.locator('#signup-email').fill(email)
    page.get_by_role('button', name='Kirim kode verifikasi').or_(page.get_by_role('button', name='Lanjut')).first.click()
    page.locator('#signup-code').or_(page.locator('#signup-storeName')).first.wait_for()
    if page.locator('#signup-code').count():
        assert code_for, 'the server asks for an email code: pass code_for'
        page.locator('#signup-code').fill(code_for(email))  # checks itself at the sixth digit
        page.locator('#signup-storeName').wait_for()


def sign_up_details(page, store='Warung Uji', phone='0812 3456 7890', address='', password=PASSWORD):
    """Step 3: shop, WhatsApp, optional address, password."""
    page.locator('#signup-storeName').fill(store)
    page.locator('#signup-phone').fill(phone)
    page.locator('#signup-address').fill(address)
    page.locator('#signup-password').fill(password)
    page.get_by_role('button', name='Buat akun, mulai').click()


def sign_up(page, email, store='Warung Uji', owner='Budi Santoso', phone='0812 3456 7890', city='', password=PASSWORD, address=None, code_for=None):
    """On /app/ with no account: every sign-up step. Leaves the page on the register (ADR-031). `city` is the old field, used as the address."""
    sign_up_start(page, email, owner=owner, code_for=code_for)
    sign_up_details(page, store=store, phone=phone, address=address if address is not None else city, password=password)
    wait_register(page)


def wait_register(page, keep_guide=False):
    """After sign-up the store is made from the sign-up details and the register (Kasir) opens; no first-time journey.
    Unless `keep_guide`, closes the data notice and the setup guide's welcome (ADR-032) so older flows can go on."""
    page.get_by_role('navigation').first.wait_for()
    if not keep_guide:
        dismiss_welcome(page)
    assert page.get_by_role('heading', name='Bahasa / Language').count() == 0, 'no first-time journey after sign-up'
    assert page.url.rstrip('/').endswith('/app'), f'lands on the register, not {page.url}'


def sign_in(page, email, password=PASSWORD):
    if page.get_by_role('radio', name='Masuk').get_attribute('aria-checked') != 'true':
        page.get_by_role('radio', name='Masuk').click()
    page.locator('#signin-email').fill(email)
    page.locator('#signin-password').fill(password)
    page.get_by_role('button', name='Masuk', exact=True).click()


def dismiss_welcome(page):
    """Closes the once-only data notice (accounts) and skips the first-run tutorial (ADR-032), back on the register."""
    button = page.get_by_role('button', name='Mengerti')
    try:
        button.wait_for(timeout=4000)
        button.click()
        button.wait_for(state='detached')
    except Exception:  # noqa: BLE001 - not shown on this device
        pass
    coach = page.get_by_test_id('coach-mark').get_by_role('dialog')
    try:
        coach.wait_for(timeout=4000)
    except Exception:  # noqa: BLE001 - not a new store
        return
    coach.get_by_role('button', name='Lewati').click()
    coach.wait_for(state='detached')
    page.goto(page.url.split('/app')[0] + '/app/')
    page.get_by_role('navigation').first.wait_for()
