import { CheckCircle2, Clock, LogOut } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { btnSecondary } from '../../components/ui/styles';
import { daysLeft } from '../../lib/accessPass';
import { formatRupiah } from '../../lib/money';
import { ApiError, billingOverview, startCheckout, type BillingOverview, type PaidPeriod, type PlanOffer } from '../../services/account';
import { useAccessStore } from '../../store/useAccessStore';
import { DATE_LOCALE, t } from '../../i18n';
import { ChangePassword } from './ChangePassword';
import { PaymentReturn } from './PaymentReturn';
import { PlanCard } from './PlanCard';
import { SettingsSection } from './SettingsSection';

const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

/** Settings → Langganan (ADR-013, ADR-031): status, the plans with Midtrans payment, payment history, sign out. */
export function SubscriptionSettings() {
  const access = useAccessStore((s) => s.access);
  const claims = useAccessStore((s) => s.claims);
  const refresh = useAccessStore((s) => s.refresh);
  const signOut = useAccessStore((s) => s.signOut);
  const [data, setData] = useState<BillingOverview | null>(null);
  const [offline, setOffline] = useState(false);
  const [paying, setPaying] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await billingOverview());
      setOffline(false);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'offline') setOffline(true);
    }
  }, []);

  useEffect(() => {
    // Sequential: refresh rotates the token that the overview call authenticates with.
    void (async () => {
      await refresh();
      setIsReady(true); // the payment check below may now use the rotated token
      await load();
    })();
  }, [refresh, load]);

  const pay = async (plan: PlanOffer) => {
    setPaying(plan.id);
    setPayError(null);
    try {
      const { redirectUrl } = await startCheckout(plan.id);
      window.location.assign(redirectUrl); // Midtrans Snap page; it sends the merchant back here with ?bayar=
    } catch (e) {
      setPaying(null);
      const code = e instanceof ApiError ? e.code : '';
      setPayError(code === 'offline' ? t('Tidak ada internet. Pembayaran butuh koneksi.') : code === 'too_many_requests' ? t('Terlalu banyak percobaan. Coba lagi dalam satu jam.') : t('Pembayaran belum bisa dibuka. Coba lagi sebentar lagi.'));
    }
  };
  const canPay = Boolean(data?.onlinePayment) && !offline;

  const status = !access
    ? ''
    : access.kind === 'active'
      ? access.plan === 'trial'
        ? t('Coba gratis, sisa {0} hari (sampai {1}).', daysLeft(access.msLeft), fmtDate(access.until))
        : t('Aktif sampai {0}.', fmtDate(access.until))
      : access.kind === 'grace'
        ? t('Berakhir {0}. Masa tenggang offline sampai {1}.', fmtDate(access.until), fmtDate(access.graceEnds))
        : t('Berakhir {0}. Penjualan baru dinonaktifkan.', fmtDate(access.until));

  return (
    <>
      {isReady && <PaymentReturn onPaid={() => void load()} />}
      <SettingsSection title={t('Status langganan')} description={claims?.email}>
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          {access?.kind === 'active' ? <CheckCircle2 aria-hidden size={18} className="text-brand-600" /> : <Clock aria-hidden size={18} className="text-warn-700" />}
          {status}
        </p>
      </SettingsSection>

      <SettingsSection title={t('Paket')} description={data && !data.onlinePayment ? t('Pembayaran online segera hadir.') : t('Bayar dengan QRIS, transfer bank, atau e-wallet. Hari yang dibayar ditambahkan setelah masa aktif sekarang.')}>
        {data ? (
          <ul className="grid gap-3 @2xl/card:grid-cols-3">
            {data.plans.map((p) => (
              <PlanCard key={p.id} plan={p} onPay={canPay ? (x) => void pay(x) : undefined} isBusy={paying === p.id} isFeatured={p.days >= 365} />
            ))}
          </ul>
        ) : (
          !offline && <p className="text-[14px] text-muted">{t('Memuat paket…')}</p>
        )}
        {offline && <p className="mt-3 text-[13px] text-warn-700">{t('Tidak ada internet. Daftar paket butuh koneksi.')}</p>}
        {payError && (
          <p role="alert" className="mt-3 text-[13px] text-danger-700">
            {payError}
          </p>
        )}
      </SettingsSection>

      {data?.payments && data.payments.length > 0 && <PaymentHistory payments={data.payments} />}

      <SettingsSection title={t('Akun')} description={t('Keluar tidak menghapus data toko di perangkat ini.')}>
        <div className="flex flex-col items-start gap-3">
          <ChangePassword />
          <button type="button" className={btnSecondary} onClick={() => void signOut()}>
            <LogOut aria-hidden size={18} />
            {t('Keluar dari akun')}
          </button>
        </div>
      </SettingsSection>
    </>
  );
}

/** Paid periods on this account, newest first (online and recorded by the admin). */
function PaymentHistory({ payments }: { payments: PaidPeriod[] }) {
  return (
    <SettingsSection title={t('Riwayat pembayaran')}>
      <ul className="divide-y divide-line">
        {payments.map((p) => (
          <li key={p.id} className="flex items-baseline justify-between gap-3 py-2.5 text-[14px]">
            <span className="min-w-0">
              <span className="font-semibold text-ink">{p.planName || t('{0} hari', p.days)}</span>
              <span className="block text-[13px] text-muted">{t('Dibayar {0} · aktif sampai {1}', fmtDate(Date.parse(`${p.paidOn}T00:00:00+07:00`)), fmtDate(p.endsAt))}</span>
            </span>
            <span className="num shrink-0 font-semibold text-ink">{formatRupiah(p.amount)}</span>
          </li>
        ))}
      </ul>
    </SettingsSection>
  );
}
