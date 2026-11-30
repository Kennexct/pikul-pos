import { Check } from 'lucide-react';
import type { GuideFacts } from '../../lib/setupGuide';
import { Sheet } from '../ui/Sheet';
import { btnPrimary } from '../ui/styles';
import { t } from '../../i18n';

interface CelebrationSheetProps {
  storeName: string;
  facts: GuideFacts;
  methodNames: readonly string[];
  onClose: () => void;
}

/** Once, when the four steps are done (ADR-032): what was set up, and what comes at the end of the day. */
export function CelebrationSheet({ storeName, facts, methodNames, onClose }: CelebrationSheetProps) {
  const rows = [
    t('{0} produk di menu', facts.productCount),
    methodNames.join(', '),
    t('Kasir sudah dibuka'),
    t('Transaksi pertama sudah dicoba'),
  ].filter(Boolean);
  return (
    <Sheet title={t('{0} siap jualan', storeName)} isOpen onClose={onClose} footer={<button type="button" onClick={onClose} className={`${btnPrimary} w-full`}>{t('Mulai jualan')}</button>}>
      <div className="flex flex-col gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-white">
          <Check aria-hidden size={26} strokeWidth={2.5} />
        </span>
        <p className="text-[15px] text-ink-soft">{t('Semua langkah dasar selesai. Ini yang sudah disiapkan:')}</p>
        <ul className="divide-y divide-line">
          {rows.map((row) => (
            <li key={row} className="flex items-center gap-2.5 py-2.5 text-[14px]">
              <Check aria-hidden size={16} strokeWidth={2.25} className="shrink-0 text-brand-600" /> {row}
            </li>
          ))}
        </ul>
        <p className="text-[14px] text-muted">{t('Tutup kasir di akhir hari dari menu Kas. Langkah lanjutan ada di Bantuan.')}</p>
      </div>
    </Sheet>
  );
}
