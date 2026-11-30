import { useNavigate } from 'react-router-dom';
import { useSetupGuide } from '../../hooks/useSetupGuide';
import { nowIso } from '../../lib/id';
import type { GuideStep } from '../../lib/setupGuide';
import { TOURS } from '../../lib/tours';
import { updateGuideMemory } from '../../services/setupGuide';
import { useGuideStore } from '../../store/useGuideStore';
import { btnSecondary, card } from '../ui/styles';
import { GuideProgressBar } from './GuidePanel';
import { GuideSteps } from './GuideSteps';
import { t } from '../../i18n';

/** "Panduan mulai" on the help page (ADR-032): progress, every step and tour, and a way back after hiding it. */
export function GuideCard() {
  const guide = useSetupGuide();
  const navigate = useNavigate();
  const startTour = useGuideStore((s) => s.startTour);
  if (!guide?.isOwner) return null;

  const showTour = (step: GuideStep) => {
    navigate(TOURS[step.tour].route);
    startTour(step.tour);
  };
  const isHidden = Boolean(guide.memory.closedAt) || !guide.memory.welcomedAt;

  return (
    <section aria-label={t('Panduan mulai')} className={`${card} overflow-hidden`}>
      <header className="px-4 pb-3 pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t('Panduan mulai')}</h2>
          <p className="num text-[13px] font-semibold text-muted">{guide.isComplete ? t('Semua selesai') : t('{0} dari {1} selesai', guide.done, guide.total)}</p>
        </div>
        <div className="mt-2.5">
          <GuideProgressBar done={guide.done} total={guide.total} />
        </div>
      </header>
      <div className="border-t border-line px-4 py-2">
        <GuideSteps steps={guide.steps} extras={guide.extras} onGo={(to) => navigate(to)} onTour={showTour} isExtrasOpen={false} />
      </div>
      {isHidden && !guide.isComplete && (
        <footer className="border-t border-line px-4 py-3">
          <button type="button" onClick={() => void updateGuideMemory(guide.storeId, { closedAt: null, welcomedAt: guide.memory.welcomedAt ?? nowIso() })} className={`${btnSecondary} h-11 w-full text-[14px]`}>
            {t('Tampilkan lagi di Kasir')}
          </button>
        </footer>
      )}
    </section>
  );
}
