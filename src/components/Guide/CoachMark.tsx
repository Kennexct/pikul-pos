import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TOURS, type TourStep } from '../../lib/tours';
import { useGuideStore } from '../../store/useGuideStore';
import { btnGhost, btnPrimary, btnSecondary } from '../ui/styles';
import { t } from '../../i18n';

const POLL_MS = 200;
const GAP = 12;
const EDGE = 16;
const PAD = 6;

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** The first element matching `selector` that is actually on screen (hidden copies have no size). */
export function visibleElement(selector: string | undefined): HTMLElement | null {
  if (!selector) return null;
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

const boxOf = (el: HTMLElement | null): Box | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
};

const sameBox = (a: Box | null, b: Box | null) => a === b || (a !== null && b !== null && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

/** Below the target when it fits, else above, else along the bottom edge; no target → bottom centre. */
function cardPosition(box: Box | null, cardHeight: number, cardWidth: number): { top: number; left: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (!box) return { top: vh - cardHeight - EDGE - 72, left: (vw - cardWidth) / 2 };
  const left = Math.min(Math.max(EDGE, box.left + box.width / 2 - cardWidth / 2), vw - cardWidth - EDGE);
  if (box.top + box.height + GAP + cardHeight + EDGE <= vh) return { top: box.top + box.height + GAP, left };
  if (box.top - GAP - cardHeight >= EDGE) return { top: box.top - GAP - cardHeight, left };
  return { top: vh - cardHeight - EDGE, left };
}

interface CoachMarkProps {
  /** Practice sale's closing card: void it (resolves when done). */
  onVoidPractice: (since: string) => Promise<void>;
}

/**
 * Coach-mark overlay for the active tour (ADR-032). The scrim never takes taps, so the merchant uses the real screen;
 * a step moves on when its target is tapped, when the next screen shows up, or on "Lanjut".
 */
export function CoachMark({ onVoidPractice }: CoachMarkProps) {
  const tour = useGuideStore((s) => s.tour);
  const nextStep = useGuideStore((s) => s.nextStep);
  const endTour = useGuideStore((s) => s.endTour);
  const [box, setBox] = useState<Box | null>(null);
  const [cardSize, setCardSize] = useState({ width: 320, height: 180 });
  const [isBusy, setIsBusy] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const scrolledFor = useRef('');
  const step: TourStep | undefined = tour ? TOURS[tour.id].steps[tour.step] : undefined;
  const stepKey = tour ? `${tour.id}:${tour.step}:${tour.startedAt}` : '';

  useEffect(() => {
    if (!step) return undefined;
    const tick = () => {
      if (step.doneWhen && visibleElement(step.doneWhen)) {
        nextStep();
        return;
      }
      const el = visibleElement(step.target);
      if (el && scrolledFor.current !== stepKey) {
        scrolledFor.current = stepKey;
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      const next = boxOf(el);
      setBox((prev) => (sameBox(prev, next) ? prev : next));
    };
    tick();
    const timer = window.setInterval(tick, POLL_MS);
    const onTap = (event: MouseEvent) => {
      if (step.advance !== 'tap') return;
      const el = visibleElement(step.target);
      if (el && event.target instanceof Node && el.contains(event.target)) window.setTimeout(nextStep, 0);
    };
    document.addEventListener('click', onTap, true);
    window.addEventListener('resize', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('click', onTap, true);
      window.removeEventListener('resize', tick);
    };
  }, [step, stepKey, nextStep]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const size = { width: card.offsetWidth, height: card.offsetHeight };
    setCardSize((prev) => (prev.width === size.width && prev.height === size.height ? prev : size));
  });

  if (!tour || !step) return null;
  const steps = TOURS[tour.id].steps;
  const isLast = tour.step === steps.length - 1 && tour.then.length === 0;
  const position = cardPosition(step.target ? box : null, cardSize.height, cardSize.width);

  const voidPractice = async () => {
    setIsBusy(true);
    try {
      await onVoidPractice(tour.startedAt);
      endTour();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-[60]" data-testid="coach-mark">
      {box && step.target ? (
        <div
          aria-hidden
          className="absolute rounded-xl shadow-[0_0_0_9999px_color-mix(in_srgb,var(--color-ink)_50%,transparent)] ring-[3px] ring-brand-200 motion-safe:transition-[top,left,width,height] motion-safe:duration-200"
          style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
        />
      ) : (
        step.isPracticeEnd && <div aria-hidden className="absolute inset-0 bg-ink/40" />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-label={TOURS[tour.id].name}
        className="pointer-events-auto absolute w-[min(340px,calc(100vw-32px))] rounded-xl bg-surface p-4 text-ink shadow-pop"
        style={{ top: position.top, left: position.left }}
      >
        <div className="flex items-center gap-2 text-[13px]">
          <span className="min-w-0 flex-1 truncate font-semibold text-brand-700">{TOURS[tour.id].name}</span>
          <span className="num shrink-0 text-muted">{t('{0} dari {1}', tour.step + 1, steps.length)}</span>
        </div>
        <p className="mt-1.5 text-[16px] font-semibold">{step.title}</p>
        <p className="mt-1 text-[14px] leading-snug text-ink-soft">{step.body}</p>
        {step.isPracticeEnd ? (
          <div className="mt-4 flex flex-col gap-2">
            <button type="button" disabled={isBusy} onClick={() => void voidPractice()} className={`${btnPrimary} w-full`}>{t('Batalkan transaksi latihan')}</button>
            <button type="button" disabled={isBusy} onClick={endTour} className={`${btnSecondary} w-full`}>{t('Simpan sebagai penjualan')}</button>
          </div>
        ) : (
          <div className="mt-3.5 flex items-center gap-1">
            <div aria-hidden className="flex flex-1 gap-1">
              {steps.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full ${i === tour.step ? 'w-4 bg-brand-600' : i < tour.step ? 'w-1.5 bg-brand-600' : 'w-1.5 bg-line'}`} />
              ))}
            </div>
            <button type="button" onClick={endTour} className={`${btnGhost} h-10 px-2.5 text-[14px]`}>{t('Lewati')}</button>
            <button type="button" onClick={nextStep} className={`${btnPrimary} h-10 px-4 text-[14px]`}>{isLast ? t('Selesai') : t('Lanjut')}</button>
          </div>
        )}
      </div>
    </div>
  );
}
