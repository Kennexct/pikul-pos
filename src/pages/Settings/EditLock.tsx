import { Check, Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import { btnSecondarySm } from '../../components/ui/styles';
import { t } from '../../i18n';

/**
 * Settings fields stay read-only (grey) until "Ubah" is tapped, so nothing is changed by a stray tap or typo
 * (Kenny, 2026-12-02). `EditButton` sits in the section header; `LockedFields` wraps the fields.
 */
export function EditButton({ isEditing, onEdit, onDone, name }: { isEditing: boolean; onEdit: () => void; onDone?: () => void; name: string }) {
  if (isEditing && !onDone) return null;
  return isEditing ? (
    <button type="button" onClick={onDone} aria-label={t('Selesai mengubah {0}', name)} className={`${btnSecondarySm} shrink-0`}>
      <Check aria-hidden size={16} /> {t('Selesai::ubah')}
    </button>
  ) : (
    <button type="button" onClick={onEdit} aria-label={t('Ubah {0}', name)} className={`${btnSecondarySm} shrink-0`}>
      <Pencil aria-hidden size={16} /> {t('Ubah')}
    </button>
  );
}

/** A fieldset that disables every input, switch and choice inside it while locked. */
export function LockedFields({ isEditing, children }: { isEditing: boolean; children: ReactNode }) {
  return (
    <fieldset disabled={!isEditing} className="m-0 min-w-0 border-0 p-0">
      {children}
    </fieldset>
  );
}
