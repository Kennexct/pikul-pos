import type { ReactNode } from 'react';
import { helperText, inputBase, labelBase } from '../../components/ui/styles';

interface Props {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  type?: 'text' | 'email' | 'tel';
  inputMode?: 'email' | 'tel' | 'text';
  placeholder?: string;
  maxLength: number;
  help?: string;
  autoFocus?: boolean;
}

/** One labelled sign-up input, with an optional helper line under it. */
export function SignUpField({ id, label, value, onChange, autoComplete, type = 'text', inputMode, placeholder, maxLength, help, autoFocus }: Props) {
  return (
    <div>
      <label htmlFor={id} className={labelBase}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        maxLength={maxLength}
        autoFocus={autoFocus}
        aria-describedby={help ? `${id}-help` : undefined}
        className={inputBase}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {help && (
        <p id={`${id}-help`} className={helperText}>
          {help}
        </p>
      )}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2.5 text-body-sm text-danger-700">
      {message}
    </p>
  );
}
