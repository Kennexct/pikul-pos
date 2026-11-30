import { ArrowRight } from 'lucide-react';
import type { FormEvent } from 'react';
import { btnPrimary } from '../../components/ui/styles';
import { t } from '../../i18n';
import { FormError, SignUpField } from './SignUpField';

interface Props {
  ownerName: string;
  email: string;
  onChange: (patch: { ownerName?: string; email?: string }) => void;
  emailCode: boolean;
  busy: boolean;
  error: string | null;
  onNext: () => void;
}

export const isStartFilled = (ownerName: string, email: string) => ownerName.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

/** Sign-up step 1 (ADR-030): only a name and an email, so starting costs a few seconds. */
export function SignUpStart({ ownerName, email, onChange, emailCode, busy, error, onNext }: Props) {
  const filled = isStartFilled(ownerName, email);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (filled && !busy) onNext();
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <SignUpField id="signup-ownerName" label={t('Nama Anda')} value={ownerName} onChange={(v) => onChange({ ownerName: v })} autoComplete="name" placeholder={t('mis. Budi Santoso')} maxLength={80} autoFocus />
      <SignUpField
        id="signup-email"
        label={t('Email')}
        type="email"
        inputMode="email"
        value={email}
        onChange={(v) => onChange({ email: v })}
        autoComplete="email"
        placeholder="nama@email.com"
        maxLength={254}
        help={emailCode ? t('Kami kirim kode 6 angka ke email ini. Email ini juga dipakai untuk masuk.') : t('Email ini dipakai untuk masuk.')}
      />
      <FormError message={error} />
      <button type="submit" className={`${btnPrimary} w-full`} disabled={busy || !filled}>
        {busy ? t('Mengirim kode…') : emailCode ? t('Kirim kode verifikasi') : t('Lanjut')}
        {!busy && <ArrowRight aria-hidden size={18} />}
      </button>
    </form>
  );
}
