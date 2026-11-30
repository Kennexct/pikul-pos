import { CalendarClock } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { NumberInput } from '../components/ui/NumberInput';
import { btnPrimary, btnSecondary, card, helperText, labelBase, option } from '../components/ui/styles';
import { t } from '../i18n';
import { loadSettings, saveTrialDays } from './api';
import { errorText, isAuthError } from './errors';
import { useLoad } from './useLoad';

const PRESETS = [7, 14, 30] as const;

/** "Masa coba gratis" (ADR-030): trial length for new sign-ups. Existing trials keep their end date. */
export function TrialSetting({ onError }: { onError: (e: unknown) => Promise<void> }) {
  const { data, reload } = useLoad(loadSettings, [], onError);
  const [editing, setEditing] = useState(false);
  const [days, setDays] = useState(14);
  const [busy, setBusy] = useState(false);
  const min = data?.min ?? 1;
  const max = data?.max ?? 90;

  const save = async () => {
    setBusy(true);
    try {
      await saveTrialDays(days);
      toast.success(t('Masa coba untuk pendaftar baru: {0} hari.', days));
      setEditing(false);
      await reload();
    } catch (e) {
      if (isAuthError(e)) await onError(e);
      else toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="trial-title" className={`${card} mb-6 p-4 md:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CalendarClock aria-hidden size={22} strokeWidth={1.75} className="shrink-0 text-brand-700" />
          <div className="min-w-0">
            <h3 id="trial-title" className="text-[15px] font-semibold text-ink">
              {t('Masa coba gratis')}
            </h3>
            <p className="text-[14px] text-ink-soft">{data ? t('{0} hari untuk setiap pendaftar baru', data.trialDays) : t('Memuat…')}</p>
          </div>
        </div>
        {!editing && data && (
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              setDays(data.trialDays);
              setEditing(true);
            }}
          >
            {t('Ubah')}
          </button>
        )}
      </div>
      {editing && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <div>
            <label htmlFor="trial-days" className={labelBase}>
              {t('Lama masa coba (hari)')}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-24">
                <NumberInput id="trial-days" value={days} onChange={setDays} min={min} max={max} isInteger />
              </div>
              {PRESETS.map((n) => (
                <button key={n} type="button" className={option(days === n)} aria-pressed={days === n} onClick={() => setDays(n)}>
                  {t('{0} hari', n)}
                </button>
              ))}
            </div>
            <p className={helperText}>{t('Berlaku untuk akun yang mendaftar setelah disimpan; halaman daftar dan halaman depan ikut berubah (±1 menit). Masa coba merchant yang sudah ada tidak berubah; ubah per merchant di Detail merchant.')}</p>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className={btnSecondary} onClick={() => setEditing(false)} disabled={busy}>
              {t('Batal')}
            </button>
            <button type="button" className={btnPrimary} onClick={() => void save()} disabled={busy || days < min || days > max}>
              {busy ? t('Menyimpan…') : t('Simpan')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
