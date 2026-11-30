import { useState } from 'react';
import { ApiError, requestSignupCode, signUp, verifySignupCode } from '../../services/account';
import { readDraft, resumeStep, saveDraft, type SignupDraft, type SignupStep } from '../../services/signupDraft';
import { useAccessStore } from '../../store/useAccessStore';
import { t } from '../../i18n';
import { authMessage } from './authErrors';
import { SignUpCodeStep } from './SignUpCodeStep';
import { SignUpDetails, type ShopDetails } from './SignUpDetails';
import { SignUpStart } from './SignUpStart';

const TITLES: Record<SignupStep, string> = { start: t('Data diri'), code: t('Verifikasi email'), details: t('Data usaha') };

/**
 * Sign-up in steps (ADR-030): name + email → 6-digit code → shop details + password. The account is made only at
 * the end, so half-done sign-ups never reach the admin list. Closing the tab keeps the step reached (signupDraft).
 * Without email set up (`emailCode` false) the code step is skipped.
 */
export function SignUpForm({ emailCode, trialDays }: { emailCode: boolean; trialDays: number }) {
  const setClaims = useAccessStore((s) => s.setClaims);
  const [draft, setDraftState] = useState<SignupDraft | null>(readDraft);
  const [step, setStep] = useState<SignupStep>(() => resumeStep(draft, Date.now()));
  const [ownerName, setOwnerName] = useState(draft?.ownerName ?? '');
  const [email, setEmail] = useState(draft?.email ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const steps: SignupStep[] = emailCode || step === 'code' ? ['start', 'code', 'details'] : ['start', 'details'];
  const index = Math.max(0, steps.indexOf(step));

  const setDraft = (d: SignupDraft | null) => {
    setDraftState(d);
    saveDraft(d);
  };
  const go = (next: SignupStep, message: string | null = null) => {
    setError(message);
    setStep(next);
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(authMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const start = () => ({ ownerName: ownerName.trim(), email: email.trim().toLowerCase() });

  const sendCode = () =>
    run(async () => {
      try {
        await requestSignupCode(start());
      } catch (err) {
        // A code went to this address less than a minute ago (e.g. "Ganti email" and back): use that one.
        if (!(err instanceof ApiError && err.code === 'too_soon' && draft?.email === start().email && draft.codeSentAt)) throw err;
        return go('code');
      }
      setDraft({ ...start(), codeSentAt: Date.now() });
      go('code');
    });
  const next = () => {
    if (emailCode) return void sendCode();
    setDraft(start());
    go('details');
  };
  const verify = (code: string) =>
    void run(async () => {
      const { ticket, expiresAt } = await verifySignupCode(start().email, code);
      setDraft({ ...start(), ticket, expiresAt });
      go('details');
    });
  const finish = (d: ShopDetails) =>
    void run(async () => {
      try {
        setClaims(await signUp({ ...start(), ...d, phone: d.phone.trim(), address: d.address.trim(), storeName: d.storeName.trim() }, draft?.ticket));
        setDraft(null);
      } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        if (err.code === 'ticket_expired' || err.code === 'code_required') {
          // The confirmation ran out (24 hours), or the server asks for one the options call missed.
          setDraft({ ...start() });
          return go('start', t('Verifikasi email sudah kedaluwarsa. Kirim kode baru untuk melanjutkan.'));
        }
        throw err;
      }
    });
  const changeEmail = () => {
    setDraft({ ...start() });
    go('start');
  };

  return (
    <div>
      <div className="mb-5">
        <p className="num text-[13px] font-semibold text-muted">
          {t('Langkah {0} dari {1}', index + 1, steps.length)} · {TITLES[step]}
        </p>
        <div aria-hidden className="mt-2 flex gap-1.5">
          {steps.map((s, i) => (
            <span key={s} className={`h-1 flex-1 rounded-full ${i <= index ? 'bg-brand-600' : 'bg-subtle'}`} />
          ))}
        </div>
      </div>
      {step === 'start' && (
        <SignUpStart
          ownerName={ownerName}
          email={email}
          onChange={(p) => {
            if (p.ownerName !== undefined) setOwnerName(p.ownerName);
            if (p.email !== undefined) setEmail(p.email);
          }}
          emailCode={emailCode}
          busy={busy}
          error={error}
          onNext={next}
        />
      )}
      {step === 'code' && <SignUpCodeStep email={start().email} sentAt={draft?.codeSentAt ?? 0} busy={busy} error={error} onVerify={verify} onResend={() => void sendCode()} onBack={() => go('start')} />}
      {step === 'details' && <SignUpDetails verifiedEmail={draft?.ticket ? start().email : null} trialDays={trialDays} busy={busy} error={error} onSubmit={finish} onChangeEmail={changeEmail} />}
    </div>
  );
}
