import { ArrowLeft, MailCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { btnGhost, btnPrimary, helperText, inputBase, labelBase } from '../../components/ui/styles';
import { t } from '../../i18n';

interface Props {
  email: string;
  busy: boolean;
  error: string | null;
  onVerify: (code: string) => void;
  onResend: () => void;
  onBack: () => void;
}

/** Sign-up step 2 (ADR-029): the 6-digit code mailed to the new address. The account is made only when it matches. */
export function SignUpCodeStep({ email, busy, error, onVerify, onResend, onBack }: Props) {
  const [code, setCode] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length === 6 && !busy) onVerify(code);
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="flex items-start gap-3 rounded-lg bg-brand-50 px-4 py-3 text-[15px] text-ink">
        <MailCheck aria-hidden size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-brand-700" />
        <p>{t('Kami mengirim kode 6 angka ke {0}. Masukkan kode itu untuk memastikan email ini milik Anda.', email)}</p>
      </div>
      <div>
        <label htmlFor="signup-code" className={labelBase}>
          {t('Kode verifikasi')}
        </label>
        <input
          id="signup-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          aria-describedby="signup-code-help"
          className={`${inputBase} text-center text-[24px] font-semibold tracking-[0.4em]`}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        <p id="signup-code-help" className={helperText}>
          {t('Berlaku 10 menit. Tidak ada di kotak masuk? Periksa folder spam.')}
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2.5 text-[14px] text-danger-700">
          {error}
        </p>
      )}
      <button type="submit" className={`${btnPrimary} w-full`} disabled={busy || code.length !== 6}>
        {busy ? t('Memeriksa…') : t('Verifikasi dan mulai 14 hari gratis')}
      </button>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className={`${btnGhost} -ml-3`} onClick={onBack} disabled={busy}>
          <ArrowLeft aria-hidden size={18} />
          {t('Ubah data')}
        </button>
        <button type="button" className={`${btnGhost} -mr-3`} onClick={onResend} disabled={busy}>
          {t('Kirim ulang kode')}
        </button>
      </div>
    </form>
  );
}
