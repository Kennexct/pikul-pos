import { useState } from 'react';
import toast from 'react-hot-toast';
import { btnPrimary, btnSecondary, helperText, inputBase, labelBase } from '../components/ui/styles';
import { t } from '../i18n';
import { saveMerchantContact, type AccountView } from './api';
import { errorText, isAuthError } from './errors';

interface Props {
  m: AccountView;
  onDone: () => void;
  onCancel: () => void;
  onError: (e: unknown) => Promise<void>;
}

/** 6281234567890 → 0812 3456 7890, the way it is typed. */
const typed = (p: string) => (p.startsWith('62') ? `0${p.slice(2)}`.replace(/^(\d{4})(\d{4})(\d+)$/, '$1 $2 $3') : p);

/** Ubah email & WhatsApp (ADR-030): the sign-in email and the number Pikul uses to reach the merchant. */
export function MerchantContactForm({ m, onDone, onCancel, onError }: Props) {
  const [email, setEmail] = useState(m.email);
  const [phone, setPhone] = useState(typed(m.phone));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = email.includes('@') && phone.replace(/\D/g, '').length >= 9;
  const emailChanged = email.trim().toLowerCase() !== m.email;

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await saveMerchantContact(m.id, email.trim(), phone.trim());
      toast.success(t('Kontak merchant tersimpan.'));
      onDone();
    } catch (e) {
      if (isAuthError(e)) await onError(e);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label className={labelBase} htmlFor="contact-email">
          {t('Email')}
        </label>
        <input id="contact-email" type="email" inputMode="email" autoComplete="off" maxLength={254} className={inputBase} value={email} onChange={(e) => setEmail(e.target.value)} />
        <p className={helperText}>{emailChanged ? t('Merchant masuk dengan email baru ini mulai sekarang. Beri tahu merchant sebelum menyimpan.') : t('Email untuk masuk dan menerima kode.')}</p>
      </div>
      <div>
        <label className={labelBase} htmlFor="contact-phone">
          {t('Nomor WhatsApp')}
        </label>
        <input id="contact-phone" type="tel" inputMode="tel" autoComplete="off" maxLength={20} className={inputBase} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0812 3456 7890" />
        <p className={helperText}>{t('Nomor yang dipakai tim Pikul untuk menghubungi merchant. Nomor di struk tetap diatur merchant di aplikasi.')}</p>
      </div>
      {error && (
        <p role="alert" className="text-body-sm text-danger-700">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className={btnSecondary} onClick={onCancel}>
          {t('Batal')}
        </button>
        <button type="button" className={btnPrimary} onClick={() => void save()} disabled={!valid || busy}>
          {busy ? t('Menyimpan…') : t('Simpan kontak')}
        </button>
      </div>
    </div>
  );
}
