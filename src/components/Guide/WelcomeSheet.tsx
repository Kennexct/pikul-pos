import { LockOpen, Package, ShoppingCart, Store, Wallet, type LucideIcon } from 'lucide-react';
import type { GuideStep, GuideStepId } from '../../lib/setupGuide';
import { LanguagePicker } from '../LanguagePicker';
import { Sheet } from '../ui/Sheet';
import { btnGhost, btnPrimary } from '../ui/styles';
import { t } from '../../i18n';

export const STEP_ICONS: Record<GuideStepId, LucideIcon> = { menu: Package, payments: Wallet, register: LockOpen, sale: ShoppingCart };

interface WelcomeSheetProps {
  storeName: string;
  steps: readonly GuideStep[];
  onStart: () => void;
  onLater: () => void;
}

/** Shown once to the owner of a brand-new store (ADR-032): what the guide covers and how long it takes. */
export function WelcomeSheet({ storeName, steps, onStart, onLater }: WelcomeSheetProps) {
  return (
    <Sheet
      title={t('{0} sudah terdaftar', storeName)}
      isOpen
      onClose={onLater}
      footer={
        <div className="flex flex-col gap-1.5">
          <button type="button" onClick={onStart} className={`${btnPrimary} w-full`}>{t('Mulai panduan')}</button>
          <button type="button" onClick={onLater} className={`${btnGhost} w-full`}>{t('Lihat-lihat dulu')}</button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
            <Store aria-hidden size={22} />
          </span>
          <p className="text-[15px] leading-relaxed text-ink-soft">{t('Empat langkah singkat sampai siap terima pembeli. Sekitar 5 menit, dan bisa dilanjutkan kapan saja.')}</p>
        </div>
        <ol className="divide-y divide-line">
          {steps.map((step) => {
            const Icon = STEP_ICONS[step.id];
            return (
              <li key={step.id} className="flex items-center gap-3 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <Icon aria-hidden size={19} />
                </span>
                <span className="min-w-0 flex-1 text-[15px]">{step.label}</span>
                <span className="shrink-0 text-[13px] text-muted">{step.duration}</span>
              </li>
            );
          })}
        </ol>
        <div className="rounded-lg bg-subtle p-3">
          <p className="mb-2 text-[13px] font-semibold text-muted">Bahasa / Language</p>
          <LanguagePicker isCompact />
        </div>
      </div>
    </Sheet>
  );
}
