import { ArrowLeft, MailCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { btnGhost, btnPrimary, helperText, inputBase, labelBase } from '../../components/ui/styles';
import { t } from '../../i18n';
import { FormError } from './SignUpField';

const RESEND_MS = 60_000;

interface Props {
  email: string;
  /** When the last code was mailed; "Kirim ulang" waits a minute after it. */
  sentAt: number;
  busy: boolean;
  error: string | null;
  onVerify: (code: string) => void;
  onResend: () => void;
  onBack: () => void;
}

/** Sign-up step 2 (ADR-029, ADR-030): the 6-digit code. Checks itself once the sixth digit is typed or pasted. */
export function SignUpCodeStep({ email, sentAt, busy, error, onVerify, onResend, onBack }: Props) {
  const [code, setCode] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const wait = Math.max(0, Math.ceil((sentAt + RESEND_MS - now) / 1000));
  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setNow(Date.now()), 1000);
    return () => window.clearTimeout(id);
  }, [wait, now]);
  // A wrong code is cleared so the next try starts empty.
  useEffect(() => {
    if (error) setCode('');
  }, [error]);

  const type = (v: string) => {
    const next = v.replace(/\D/g, '').slice(0, 6);
    setCode(next);
    if (next.length === 6 && !busy) onVerify(next);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length === 6 && !busy) onVerify(code);
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="flex items-start gap-3 rounded-lg bg-brand-50 px-4 py-3 text-body text-ink">
        <MailCheck aria-hidden size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-brand-700" />
        <p>{t('Kode 6 angka sudah dikirim ke {0}.', email)}</p>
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
          className={`${inputBase} num text-center text-amount-lg font-semibold tracking-[0.4em]`}
          value={code}
          onChange={(e) => type(e.target.value)}
        />
        <p id="signup-code-help" className={helperText}>
          {t('Berlaku 10 menit. Tidak ada di kotak masuk? Periksa folder spam.')}
        </p>
      </div>
      <FormError message={error} />
      <button type="submit" className={`${btnPrimary} w-full`} disabled={busy || code.length !== 6}>
        {busy ? t('Memeriksa…') : t('Verifikasi email')}
      </button>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className={`${btnGhost} -ml-3`} onClick={onBack} disabled={busy}>
          <ArrowLeft aria-hidden size={18} />
          {t('Ganti email')}
        </button>
        <button type="button" className={`${btnGhost} num -mr-3`} onClick={onResend} disabled={busy || wait > 0}>
          {wait > 0 ? t('Kirim ulang ({0} dtk)', wait) : t('Kirim ulang kode')}
        </button>
      </div>
    </form>
  );
}
