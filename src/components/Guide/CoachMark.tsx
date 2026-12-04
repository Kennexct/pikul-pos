import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TOURS, type TourStep } from '../../lib/tours';
import { useGuideStore } from '../../store/useGuideStore';
import { btnGhost, btnPrimary } from '../ui/styles';
import { t } from '../../i18n';

const POLL_MS = 200;
const GAP = 12;
const EDGE = 16;
const PAD = 6;
/** How long a step's target may be gone before the tour steps back (screens animate in and out). */
const LOST_MS = 700;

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

const boxOf = (el: HTMLElement | null, pad = PAD): Box | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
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

/** Next to a pop-up so it never covers the pop-up's own buttons: right, left, above, else at the top of the screen. */
function besidePosition(panel: Box, field: Box | null, cardHeight: number, cardWidth: number): { top: number; left: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const anchor = field ?? panel;
  const top = Math.min(Math.max(EDGE, anchor.top + anchor.height / 2 - cardHeight / 2), vh - cardHeight - EDGE);
  if (panel.left + panel.width + GAP + cardWidth + EDGE <= vw) return { top, left: panel.left + panel.width + GAP };
  if (panel.left - GAP - cardWidth >= EDGE) return { top, left: panel.left - GAP - cardWidth };
  const left = Math.min(Math.max(EDGE, panel.left + panel.width / 2 - cardWidth / 2), vw - cardWidth - EDGE);
  if (panel.top - GAP - cardHeight >= EDGE) return { top: panel.top - GAP - cardHeight, left };
  return { top: EDGE, left };
}

/** The open pop-up (Sheet) that holds `el`, if any: the whole pop-up is lit, not just the field. */
const popupOf = (el: HTMLElement | null): HTMLElement | null => el?.closest<HTMLElement>('[aria-modal="true"]') ?? null;

/** Earlier step that opens the screen this step is on (it has `doneWhen`): where to go back when that screen closes. */
export function reopenStep(steps: readonly TourStep[], index: number): number | null {
  for (let i = index - 1; i >= 0; i -= 1) if (steps[i]?.doneWhen) return i;
  return null;
}

/**
 * Coach-mark overlay for the active tour (ADR-034). The scrim never takes taps, so the merchant uses the real screen;
 * a step moves on when its target is tapped, when the next screen shows up, or on "Lanjut".
 */
export function CoachMark() {
  const tour = useGuideStore((s) => s.tour);
  const nextStep = useGuideStore((s) => s.nextStep);
  const endTour = useGuideStore((s) => s.endTour);
  const goToStep = useGuideStore((s) => s.goToStep);
  const [box, setBox] = useState<Box | null>(null);
  const [panelBox, setPanelBox] = useState<Box | null>(null);
  const [cardSize, setCardSize] = useState({ width: 320, height: 180 });
  const cardRef = useRef<HTMLDivElement>(null);
  const scrolledFor = useRef('');
  const step: TourStep | undefined = tour ? TOURS[tour.id].steps[tour.step] : undefined;
  const stepKey = tour ? `${tour.id}:${tour.step}:${tour.startedAt}` : '';

  useEffect(() => {
    if (!step) return undefined;
    let missingSince: number | null = null;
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
      const panel = boxOf(popupOf(el), 0);
      setPanelBox((prev) => (sameBox(prev, panel) ? prev : panel));
      // The pop-up this step lives in was closed (backdrop, Escape, X): go back to the step that opens it.
      if (step.target && !el && tour) {
        missingSince ??= Date.now();
        const back = reopenStep(TOURS[tour.id].steps, tour.step);
        if (back !== null && Date.now() - missingSince > LOST_MS) goToStep(back);
      } else {
        missingSince = null;
      }
    };
    tick();
    const timer = window.setInterval(tick, POLL_MS);
    const onTap = (event: MouseEvent) => {
      if (step.advance !== 'tap') return;
      const el = visibleElement(step.target);
      if (!el || !(event.target instanceof Node) || !el.contains(event.target)) return;
      if (step.blocksTap) {
        // Practice: the tap is shown, never acted on (no sale is ever saved, ADR-034).
        event.preventDefault();
        event.stopPropagation();
      }
      window.setTimeout(nextStep, 0);
    };
    document.addEventListener('click', onTap, true);
    window.addEventListener('resize', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('click', onTap, true);
      window.removeEventListener('resize', tick);
    };
  }, [step, stepKey, nextStep, goToStep, tour]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const size = { width: card.offsetWidth, height: card.offsetHeight };
    setCardSize((prev) => (prev.width === size.width && prev.height === size.height ? prev : size));
  });

  if (!tour || !step) return null;
  const steps = TOURS[tour.id].steps;
  const isLast = tour.step === steps.length - 1 && tour.then.length === 0;
  const lit = step.target ? (panelBox ?? box) : null;
  const position = step.target && panelBox ? besidePosition(panelBox, box, cardSize.height, cardSize.width) : cardPosition(step.target ? box : null, cardSize.height, cardSize.width);

  return (
    <div className="pointer-events-none fixed inset-0 z-[60]" data-testid="coach-mark">
      {lit ? (
        <>
          <div
            aria-hidden
            className={`absolute rounded-xl shadow-[0_0_0_9999px_color-mix(in_srgb,var(--color-ink)_50%,transparent)] motion-safe:transition-[top,left,width,height] motion-safe:duration-200 ${panelBox ? '' : 'ring-[3px] ring-brand-200'}`}
            style={{ top: lit.top, left: lit.left, width: lit.width, height: lit.height }}
          />
          {panelBox && box && (
            <div aria-hidden className="absolute rounded-xl ring-[3px] ring-brand-600 motion-safe:transition-[top,left,width,height] motion-safe:duration-200" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} />
          )}
        </>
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
        <div className="flex items-center gap-2 text-meta">
          <span className="min-w-0 flex-1 truncate font-semibold text-brand-700">{TOURS[tour.id].name}</span>
          <span className="num shrink-0 text-muted">{t('{0} dari {1}', tour.step + 1, steps.length)}</span>
        </div>
        <p className="mt-1.5 text-heading font-semibold">{step.title}</p>
        <p className="mt-1 text-body-sm leading-snug text-ink-soft">{step.body}</p>
        {(
          <div className="mt-3.5 flex items-center gap-1">
            <div aria-hidden className="flex flex-1 gap-1">
              {steps.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full ${i === tour.step ? 'w-4 bg-brand-600' : i < tour.step ? 'w-1.5 bg-brand-600' : 'w-1.5 bg-line'}`} />
              ))}
            </div>
            <button type="button" onClick={endTour} className={`${btnGhost} px-2.5 text-body-sm!`}>{t('Lewati')}</button>
            <button type="button" onClick={nextStep} className={`${btnPrimary} h-11! px-4 text-body-sm!`}>{isLast ? t('Selesai') : t('Lanjut')}</button>
          </div>
        )}
      </div>
    </div>
  );
}
