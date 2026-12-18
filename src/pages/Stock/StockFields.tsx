import { inputBase, labelBase } from '../../components/ui/styles';
import { UNITS_OF, unitSymbol } from '../../lib/stock';
import type { StockDisplayUnit, StockUnit } from '../../types';
import { t } from '../../i18n';

interface QtyFieldProps {
  id: string;
  label: string;
  text: string;
  onText: (text: string) => void;
  unit: StockDisplayUnit;
  /** Lets the user type in kg or g (l or ml) for this base unit. Absent = unit fixed. */
  base?: StockUnit;
  onUnit?: (unit: StockDisplayUnit) => void;
  placeholder?: string;
  isInvalid?: boolean;
}

/** Quantity with its unit: "1,5" + kg. Decimals with a comma or a dot. */
export function QtyField({ id, label, text, onText, unit, base, onUnit, placeholder = '0', isInvalid = false }: QtyFieldProps) {
  const units = base ? UNITS_OF[base] : [unit];
  return (
    <div>
      <label htmlFor={id} className={labelBase}>
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          aria-invalid={isInvalid || undefined}
          onChange={(e) => onText(e.target.value)}
          className={`${inputBase} num min-w-0 flex-1 text-right ${isInvalid ? 'border-danger-600' : ''}`}
        />
        {units.length > 1 && onUnit ? (
          <select aria-label={t('Satuan')} value={unit} onChange={(e) => onUnit(e.target.value as StockDisplayUnit)} className={`${inputBase} w-24 max-w-24 shrink-0`}>
            {units.map((u) => (
              <option key={u} value={u}>
                {unitSymbol(u)}
              </option>
            ))}
          </select>
        ) : (
          <span className="flex h-12 w-16 items-center text-body text-muted">{unitSymbol(unit)}</span>
        )}
      </div>
    </div>
  );
}

export const UNIT_CHOICES: ReadonlyArray<{ value: StockDisplayUnit; label: string }> = [
  { value: 'pcs', label: t('Satuan (pcs, butir, botol)') },
  { value: 'kg', label: t('Berat (kg / g)') },
  { value: 'l', label: t('Cair (liter / ml)') },
];
