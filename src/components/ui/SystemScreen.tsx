import { ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '../Brand/Logo';
import { card, receiptRule } from './styles';
import { t } from '../../i18n';

export interface SlipRow {
  label: string;
  value: string;
}

interface SystemScreenProps {
  title: string;
  description: string;
  /** Lines on the slip, printed like a receipt (address, time, ...). */
  rows: readonly SlipRow[];
  /** The slip's "total": the status code, under the dashed receipt rule. */
  total: SlipRow;
  actions: ReactNode;
  /** One reassuring line under the buttons, e.g. that sales on this device are safe. */
  note?: string;
  /** Inside AppShell: no logo, fills the content column instead of the whole window. */
  inShell?: boolean;
}

/**
 * Pikul's system pages (404, crash, boot failure): a short heading and a thermal-receipt slip whose
 * "total" is the status code. The dashed rule is the same signature drawn above money totals.
 * Static twins: /404.html and /maintenance.html (hand-written, same classes); keep them in step.
 */
export function SystemScreen({ title, description, rows, total, actions, note, inShell = false }: SystemScreenProps) {
  const Root = inShell ? 'div' : 'main';
  return (
    <Root
      className={
        inShell
          ? 'flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 py-10 md:justify-center'
          : 'flex min-h-dvh flex-col items-center bg-canvas px-4 py-8 text-ink md:justify-center md:py-12'
      }
    >
      {!inShell && (
        <a href="/" className="mb-8" aria-label={t('Pikul, ke halaman utama')}>
          <Logo size={34} />
        </a>
      )}
      <div className="w-full max-w-[420px]">
        <h1 className="text-balance text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{description}</p>

        <div className={`${card} mt-6 px-4 pb-3 pt-3.5 font-mono text-[13px]`}>
          <dl>
            {rows.map((row) => (
              <div key={row.label} className="flex justify-between gap-4 py-0.5">
                <dt className="shrink-0 text-muted">{row.label}</dt>
                <dd className="min-w-0 truncate text-right text-ink">{row.value}</dd>
              </div>
            ))}
          </dl>
          <div className={`${receiptRule} mt-2.5 flex items-baseline justify-between gap-4 border-t pt-2.5`}>
            <span className="font-semibold text-ink">{total.label}</span>
            <span className="num text-[26px] font-semibold tracking-[-0.02em] text-ink">{total.value}</span>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:[&>*]:flex-1 sm:[&>*]:basis-0">{actions}</div>
        {note && (
          <p className="mt-5 flex items-start gap-2 text-[13px] leading-relaxed text-muted">
            <ShieldCheck aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-brand-600" />
            {note}
          </p>
        )}
      </div>
    </Root>
  );
}

/** "30 Nov 2026, 12.04" in the interface locale: when the page was shown, for a support message. */
export function slipTime(locale: string, date = new Date()): string {
  return date.toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
