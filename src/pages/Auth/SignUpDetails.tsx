import { CircleCheck, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { btnPrimary, helperText, labelBase } from '../../components/ui/styles';
import { t } from '../../i18n';
import { PasswordInput } from './PasswordInput';
import { FormError, SignUpField } from './SignUpField';

export interface ShopDetails {
  storeName: string;
  phone: string;
  address: string;
  password: string;
}
const EMPTY: ShopDetails = { storeName: '', phone: '', address: '', password: '' };

interface Props {
  /** Shown as confirmed when the code step ran. */
  verifiedEmail: string | null;
  trialDays: number;
  busy: boolean;
  error: string | null;
  onSubmit: (d: ShopDetails) => void;
  onChangeEmail: () => void;
}

/** Sign-up step 3 (ADR-030): the shop and a password. Address is optional; it can be filled later in Settings → Profil toko. */
export function SignUpDetails({ verifiedEmail, trialDays, busy, error, onSubmit, onChangeEmail }: Props) {
  const [d, setD] = useState<ShopDetails>(EMPTY);
  const set = (k: keyof ShopDetails) => (v: string) => setD((x) => ({ ...x, [k]: v }));
  const filled = d.storeName.trim().length >= 2 && d.phone.replace(/\D/g, '').length >= 9 && d.password.length >= 8;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (filled && !busy) onSubmit(d);
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {verifiedEmail && (
        <div className="flex items-center gap-2.5 rounded-lg bg-brand-50 px-3 py-2.5 text-[14px] text-ink">
          <CircleCheck aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-brand-700" />
          <p className="min-w-0 flex-1 truncate">{t('{0} terverifikasi', verifiedEmail)}</p>
          <button type="button" className="h-9 shrink-0 rounded-md px-2 text-[13px] font-semibold text-brand-700 hover:bg-brand-100" onClick={onChangeEmail} disabled={busy}>
            {t('Ganti')}
          </button>
        </div>
      )}
      <SignUpField id="signup-storeName" label={t('Nama usaha')} value={d.storeName} onChange={set('storeName')} autoComplete="organization" placeholder={t('mis. Bakso Pak Kumis')} maxLength={60} autoFocus />
      <SignUpField
        id="signup-phone"
        label={t('Nomor WhatsApp')}
        type="tel"
        inputMode="tel"
        value={d.phone}
        onChange={set('phone')}
        autoComplete="tel"
        placeholder="0812 3456 7890"
        maxLength={20}
        help={t('Tampil di struk. Tim Pikul juga memakainya untuk info akun.')}
      />
      <SignUpField
        id="signup-address"
        label={
          <>
            {t('Alamat usaha')} <span className="font-normal text-muted">{t('(opsional)')}</span>
          </>
        }
        value={d.address}
        onChange={set('address')}
        autoComplete="street-address"
        placeholder={t('Jl. Melati No. 5, Depok')}
        maxLength={200}
        help={t('Tampil di struk. Bisa diisi nanti di Pengaturan.')}
      />
      <div>
        <label htmlFor="signup-password" className={labelBase}>
          {t('Buat kata sandi')}
        </label>
        <PasswordInput id="signup-password" value={d.password} onChange={set('password')} autoComplete="new-password" describedBy="signup-password-help" />
        <p id="signup-password-help" className={helperText}>
          {t('Minimal 8 karakter.')}
        </p>
      </div>
      <FormError message={error} />
      <button type="submit" className={`${btnPrimary} w-full`} disabled={busy || !filled}>
        <UserPlus aria-hidden size={18} />
        {busy ? t('Membuat akun…') : t('Buat akun, mulai {0} hari gratis', trialDays)}
      </button>
      <p className="text-center text-[13px] text-muted">{t('Data ini dipakai tim Pikul untuk menghubungi Anda soal akun dan langganan.')}</p>
    </form>
  );
}
