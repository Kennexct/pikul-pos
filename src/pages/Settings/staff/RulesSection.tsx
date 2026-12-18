import { useState } from 'react';
import toast from 'react-hot-toast';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { btnGhost, btnPrimary, fieldGrid, helperText, labelBase } from '../../../components/ui/styles';
import { PERCENT_MAX } from '../../../constants';
import { updateStore } from '../../../services/bootstrap';
import type { PermissionLevel, Store, StoreRules } from '../../../types';
import { SettingsSection } from '../SettingsSection';
import { EditButton, LockedFields } from '../EditLock';
import { t } from '../../../i18n';
import { NumberInput } from '../../../components/ui/NumberInput';

type RuleChoice = 'free' | 'pin';
const RULE_OPTIONS = [
  { value: 'free', label: t('Kasir boleh langsung') },
  { value: 'pin', label: t('Perlu PIN pemilik') },
] as const;
const MAX_REFUND_WINDOW_DAYS = 90;

/** `owner_only` and `cashier_with_pin` behave the same (ADR-004), so the UI offers two choices. */
const toChoice = (level: PermissionLevel): RuleChoice => (level === 'cashier' ? 'free' : 'pin');
const toLevel = (choice: RuleChoice): PermissionLevel => (choice === 'free' ? 'cashier' : 'cashier_with_pin');

/** Rules a cashier works under: void, refund, price change (ADR-036), discount limit, refund window (PRD M11/M14). */
export function RulesSection({ store }: { store: Store }) {
  const [rules, setRules] = useState<StoreRules>(store.settings);
  const update = (patch: Partial<StoreRules>) => setRules((prev) => ({ ...prev, ...patch }));
  const isDirty = JSON.stringify(rules) !== JSON.stringify(store.settings);
  const [isEditing, setIsEditing] = useState(false);

  const save = async () => {
    try {
      await updateStore({ ...store, settings: rules });
      setIsEditing(false);
      toast.success(t('Aturan kasir disimpan'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Gagal menyimpan aturan.'));
    }
  };

  return (
    <SettingsSection
      title={t('Aturan kasir')}
      description={t('Berlaku saat mode pemilik terkunci. Tanpa PIN pemilik, semua tindakan terbuka.')}
      action={<EditButton isEditing={isEditing} onEdit={() => setIsEditing(true)} onDone={isDirty ? undefined : () => setIsEditing(false)} name={t('Aturan kasir')} />}
      footer={
        isEditing && isDirty ? (
          <>
            <button type="button" onClick={() => { setRules(store.settings); setIsEditing(false); }} className={`${btnGhost} h-11`}>
              {t('Batal')}
            </button>
            <button type="button" onClick={() => void save()} className={`${btnPrimary} h-11`}>
              {t('Simpan aturan')}
            </button>
          </>
        ) : undefined
      }
    >
      <LockedFields isEditing={isEditing}>
        <div className="flex flex-col gap-5">
          <div>
            <p className={labelBase}>{t('Void (batalkan transaksi hari ini)')}</p>
            <SegmentedControl label={t('Aturan void')} options={RULE_OPTIONS} value={toChoice(rules.voidPermission)} onChange={(c) => update({ voidPermission: toLevel(c) })} />
          </div>
          <div>
            <p className={labelBase}>{t('Refund')}</p>
            <SegmentedControl label={t('Aturan refund')} options={RULE_OPTIONS} value={toChoice(rules.refundPermission)} onChange={(c) => update({ refundPermission: toLevel(c) })} />
          </div>
          <div>
            <p className={labelBase}>{t('Ubah harga menu dari Kasir')}</p>
            <SegmentedControl
              label={t('Aturan ubah harga')}
              options={RULE_OPTIONS}
              value={toChoice(rules.priceChangePermission ?? 'owner_only')}
              onChange={(c) => update({ priceChangePermission: toLevel(c) })}
            />
          </div>
          <div>
            <p className={labelBase}>{t('Stok masuk dan opname')}</p>
            <SegmentedControl
              label={t('Aturan ubah stok')}
              options={RULE_OPTIONS}
              value={toChoice(rules.stockPermission ?? 'owner_only')}
              onChange={(c) => update({ stockPermission: toLevel(c) })}
            />
          </div>
          <div className={fieldGrid}>
            <div>
              <label htmlFor="rule-discount" className={labelBase}>{t('Batas diskon kasir (%)')}</label>
              <NumberInput id="rule-discount" isInteger max={PERCENT_MAX} value={rules.cashierMaxDiscountPct} onChange={(cashierMaxDiscountPct) => update({ cashierMaxDiscountPct })} />
              <p className={helperText}>{t('Di atas batas ini perlu PIN pemilik.')}</p>
            </div>
            <div>
              <label htmlFor="rule-refund-window" className={labelBase}>{t('Batas waktu refund (hari)')}</label>
              <NumberInput id="rule-refund-window" isInteger max={MAX_REFUND_WINDOW_DAYS} value={rules.refundWindowDays} onChange={(refundWindowDays) => update({ refundWindowDays })} />
              <p className={helperText}>{t('0 = hanya di hari yang sama.')}</p>
            </div>
          </div>
        </div>
      </LockedFields>
    </SettingsSection>
  );
}
