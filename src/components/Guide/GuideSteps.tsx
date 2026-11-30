import { Check, ChevronDown, ChevronRight, HardDriveDownload, KeyRound, PlayCircle, ReceiptText, Users, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { GuideExtra, GuideExtraId, GuideStep } from '../../lib/setupGuide';
import { btnGhost, btnPrimary } from '../ui/styles';
import { t } from '../../i18n';

const EXTRA_ICONS: Record<GuideExtraId, LucideIcon> = { pin: KeyRound, staff: Users, receipt: ReceiptText, backup: HardDriveDownload };

interface GuideStepsProps {
  steps: readonly GuideStep[];
  extras: readonly GuideExtra[];
  /** Opens the step's page. */
  onGo: (to: string) => void;
  /** "Tunjukkan caranya": the step's coach-mark tour. */
  onTour: (step: GuideStep) => void;
  /** Extras start folded on phone. */
  isExtrasOpen?: boolean;
}

function StepBadge({ index, state }: { index: number; state: 'done' | 'current' | 'todo' }) {
  if (state === 'done') {
    return (
      <span aria-label={t('selesai')} role="img" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
        <Check aria-hidden size={16} strokeWidth={2.5} />
      </span>
    );
  }
  const tone = state === 'current' ? 'border-brand-600 text-brand-700' : 'border-line-strong text-muted';
  return <span className={`num flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[1.5px] text-[13px] font-semibold ${tone}`}>{index + 1}</span>;
}

/** The guide's steps: the first open one unfolded with its action, done ones struck through, then the extras. */
export function GuideSteps({ steps, extras, onGo, onTour, isExtrasOpen = true }: GuideStepsProps) {
  const [showExtras, setShowExtras] = useState(isExtrasOpen);
  const currentIndex = steps.findIndex((s) => !s.isDone);

  return (
    <div>
      <ol aria-label={t('Langkah panduan')}>
        {steps.map((step, index) => {
          const state = step.isDone ? 'done' : index === currentIndex ? 'current' : 'todo';
          if (state === 'current') {
            return (
              <li key={step.id} aria-current="step" className="-mx-1 my-1.5 flex gap-3 rounded-lg border border-brand-200 bg-brand-50 p-3.5">
                <StepBadge index={index} state={state} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[15px] font-semibold text-ink">{step.label}</span>
                    <span className="shrink-0 text-[13px] text-muted">{step.duration}</span>
                  </div>
                  <p className="mb-3 mt-1 text-[14px] leading-snug text-ink-soft">{step.hint}</p>
                  <div className="flex flex-wrap items-center gap-1">
                    <button type="button" onClick={() => (step.isTourOnly ? onTour(step) : onGo(step.to))} className={`${btnPrimary} h-11 text-[14px]`}>{step.action}</button>
                    {!step.isTourOnly && (
                      <button type="button" onClick={() => onTour(step)} className={`${btnGhost} text-[14px] text-brand-700!`}>
                        <PlayCircle aria-hidden size={17} /> {t('Tunjukkan caranya')}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          }
          return (
            <li key={step.id} className="border-t border-line first:border-t-0">
              <button type="button" onClick={() => (step.isDone ? onGo(step.to) : onTour(step))} className="flex min-h-13 w-full items-center gap-3 px-1 py-2.5 text-left hover:bg-subtle">
                <StepBadge index={index} state={state} />
                <span className={`min-w-0 flex-1 text-[15px] ${step.isDone ? 'text-muted line-through decoration-line-strong' : 'text-ink'}`}>{step.label}</span>
                <span className="shrink-0 text-[13px] text-muted">{step.isDone ? t('Selesai') : step.duration}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-3 border-t border-line pt-1">
        <button type="button" aria-expanded={showExtras} onClick={() => setShowExtras(!showExtras)} className="flex min-h-11 w-full items-center justify-between text-left text-[14px] font-semibold text-ink">
          {t('Lanjutan, kapan saja')}
          <ChevronDown aria-hidden size={18} className={`text-muted transition-transform ${showExtras ? 'rotate-180' : ''}`} />
        </button>
        {showExtras && (
          <ul>
            {extras.map((extra) => {
              const Icon = EXTRA_ICONS[extra.id];
              return (
                <li key={extra.id}>
                  <button type="button" onClick={() => onGo(extra.to)} className="flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-subtle">
                    {extra.isDone ? <Check aria-label={t('selesai')} size={20} className="shrink-0 text-brand-600" /> : <Icon aria-hidden size={20} className="shrink-0 text-muted" />}
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[14px] ${extra.isDone ? 'text-muted' : 'text-ink'}`}>{extra.label}</span>
                      <span className="block text-[13px] text-muted">{extra.hint}</span>
                    </span>
                    <ChevronRight aria-hidden size={16} className="shrink-0 text-faint" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
