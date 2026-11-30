import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../hooks/useAppData';
import { useIsWide } from '../../hooks/useIsWide';
import { useSetupGuide } from '../../hooks/useSetupGuide';
import { APP_EVENTS } from '../../lib/appEvents';
import { nowIso } from '../../lib/id';
import type { GuideStep } from '../../lib/setupGuide';
import { TOURS } from '../../lib/tours';
import { updateGuideMemory, voidPracticeSale } from '../../services/setupGuide';
import { useAccessStore } from '../../store/useAccessStore';
import { useGuideStore } from '../../store/useGuideStore';
import { isDailyNoticePending } from '../Access/DailyTotals';
import { CelebrationSheet } from './CelebrationSheet';
import { CoachMark } from './CoachMark';
import { GuidePanel } from './GuidePanel';
import { WelcomeSheet } from './WelcomeSheet';
import { t } from '../../i18n';

/** Waits for the once-only data notice, so two sheets never stack on the first visit. */
function useNoticeDone(): boolean {
  const hasAccount = useAccessStore((s) => s.claims !== null);
  const [isDone, setIsDone] = useState(() => !isDailyNoticePending(hasAccount));
  useEffect(() => {
    if (isDone) return undefined;
    const done = () => setIsDone(true);
    window.addEventListener(APP_EVENTS.dailyNoticeClosed, done);
    return () => window.removeEventListener(APP_EVENTS.dailyNoticeClosed, done);
  }, [isDone]);
  return isDone;
}

/** True once no pop-up is open (polled while `isWanted`), so the guide never covers a sale's receipt. Stays true. */
function useQuietScreen(isWanted: boolean): boolean {
  const [isQuiet, setIsQuiet] = useState(false);
  useEffect(() => {
    if (!isWanted || isQuiet) return undefined;
    const check = () => setIsQuiet(document.querySelector('[aria-modal="true"]') === null);
    check();
    const timer = window.setInterval(check, 500);
    return () => window.clearInterval(timer);
  }, [isWanted, isQuiet]);
  return isQuiet;
}

/** Everything of the setup guide that floats over the app (ADR-032): welcome, guide panel, coach-marks, celebration. */
export function GuideHost() {
  const guide = useSetupGuide();
  const { store, catalog, cashierId, access } = useAppData();
  const navigate = useNavigate();
  const isWide = useIsWide();
  const isNoticeDone = useNoticeDone();
  const isPanelOpen = useGuideStore((s) => s.isPanelOpen);
  const tour = useGuideStore((s) => s.tour);
  const { openPanel, closePanel, startTour } = useGuideStore.getState();
  const canCelebrate = useQuietScreen(Boolean(guide?.showCelebration) && !tour);

  if (!guide || !store || !guide.isOwner) return null;

  const remember = (patch: Parameters<typeof updateGuideMemory>[1]) => void updateGuideMemory(guide.storeId, patch);
  const go = (to: string) => {
    if (!isWide) closePanel();
    navigate(to);
  };
  const showTour = (step: GuideStep) => {
    navigate(TOURS[step.tour].route);
    startTour(step.tour);
  };
  const voidPractice = async (since: string) => {
    try {
      const receiptNo = await voidPracticeSale(store, since, cashierId, access);
      toast.success(t('Transaksi latihan {0} dibatalkan', receiptNo));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Gagal membatalkan transaksi.'));
    }
  };
  const methodNames = (catalog?.paymentMethods ?? []).filter((m) => m.isActive && !m.deletedAt).map((m) => m.name);

  return (
    <>
      {guide.showWelcome && isNoticeDone && (
        <WelcomeSheet
          storeName={store.name}
          steps={guide.steps}
          onStart={() => {
            remember({ welcomedAt: nowIso() });
            openPanel();
          }}
          onLater={() => remember({ welcomedAt: nowIso() })}
        />
      )}
      {isPanelOpen && !tour && <GuidePanel guide={guide} onClose={closePanel} onGo={go} onTour={showTour} />}
      {guide.showCelebration && !tour && canCelebrate && (
        <CelebrationSheet storeName={store.name} facts={guide.facts} methodNames={methodNames} onClose={() => remember({ celebratedAt: nowIso() })} />
      )}
      <CoachMark onVoidPractice={voidPractice} />
    </>
  );
}
