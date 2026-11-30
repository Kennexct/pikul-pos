import { X } from 'lucide-react';
import type { SetupGuideState } from '../../hooks/useSetupGuide';
import { useIsWide } from '../../hooks/useIsWide';
import type { GuideStep } from '../../lib/setupGuide';
import { Sheet } from '../ui/Sheet';
import { GuideSteps } from './GuideSteps';
import { t } from '../../i18n';

interface GuidePanelProps {
  guide: SetupGuideState;
  onClose: () => void;
  onGo: (to: string) => void;
  onTour: (step: GuideStep) => void;
}

export function GuideProgressBar({ done, total }: { done: number; total: number }) {
  return (
    <div role="progressbar" aria-label={t('Kemajuan panduan')} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="flex gap-1.5">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1 flex-1 rounded-full ${i < done ? 'bg-brand-600' : 'bg-subtle'}`} />
      ))}
    </div>
  );
}

const footNote = () => <p className="text-[13px] text-muted">{t('Tersimpan di perangkat ini, juga saat offline. Buka lagi dari Bantuan.')}</p>;

/**
 * "Panduan mulai" (ADR-032): bottom sheet on phone; on tablet a panel docked on the right, so the register stays
 * visible and usable beside it.
 */
export function GuidePanel({ guide, onClose, onGo, onTour }: GuidePanelProps) {
  const isWide = useIsWide();
  const status = t('Panduan mulai · {0} dari {1} selesai', guide.done, guide.total);
  const steps = <GuideSteps steps={guide.steps} extras={guide.extras} onGo={onGo} onTour={onTour} isExtrasOpen={isWide} />;

  if (!isWide) {
    return (
      <Sheet title={t('Siapkan toko untuk jualan')} subtitle={status} isOpen onClose={onClose} footer={footNote()}>
        <div className="mb-3">
          <GuideProgressBar done={guide.done} total={guide.total} />
        </div>
        {steps}
      </Sheet>
    );
  }

  return (
    <aside aria-label={t('Panduan mulai')} className="animate-fade fixed bottom-3 right-3 top-3 z-30 flex w-[400px] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
      <header className="border-b border-line px-5 pb-3 pt-4">
        <div className="flex items-center gap-2">
          <p className="num min-w-0 flex-1 text-[13px] font-semibold text-muted">{status}</p>
          <button type="button" aria-label={t('Tutup panduan')} onClick={onClose} className="-mr-2 flex h-10 w-10 items-center justify-center rounded-lg text-ink-soft hover:bg-subtle">
            <X aria-hidden size={18} />
          </button>
        </div>
        <h2 className="mb-3 mt-1 text-[20px] font-semibold tracking-[-0.02em]">{t('Siapkan toko untuk jualan')}</h2>
        <GuideProgressBar done={guide.done} total={guide.total} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-2">{steps}</div>
      <footer className="border-t border-line px-5 py-3">{footNote()}</footer>
    </aside>
  );
}
