import type { ReactNode } from 'react';
import { t } from '../../i18n';
import { Sheet } from './Sheet';
import { btnDangerSolid, btnPrimary, btnSecondary } from './styles';

interface ConfirmSheetProps {
  title: string;
  /** One or two sentences: what happens, and whether it can be undone. */
  message: ReactNode;
  confirmLabel: string;
  isOpen: boolean;
  onConfirm: () => void;
  onClose: () => void;
  /** Destructive actions (delete, void, deactivate) get the solid danger button. Default true. */
  isDanger?: boolean;
  isBusy?: boolean;
}

/**
 * The one confirm dialog (never `window.confirm`): Batal on the left, the action on the right and filling the row.
 */
export function ConfirmSheet({ title, message, confirmLabel, isOpen, onConfirm, onClose, isDanger = true, isBusy = false }: ConfirmSheetProps) {
  return (
    <Sheet
      title={title}
      isOpen={isOpen}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={btnSecondary}>{t('Batal')}</button>
          <button type="button" disabled={isBusy} onClick={onConfirm} className={`${isDanger ? btnDangerSolid : btnPrimary} flex-1`}>
            {confirmLabel}
          </button>
        </div>
      }
    >
      <div className="text-body-sm text-ink-soft">{message}</div>
    </Sheet>
  );
}
