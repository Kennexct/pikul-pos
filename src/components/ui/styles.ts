/**
 * Shared class strings built ONLY from semantic tokens (src/index.css).
 * Touch targets: 44px minimum, 48px for primary actions.
 */
const btnBase =
  'inline-flex items-center justify-center gap-2 rounded-lg text-body font-semibold transition-[background-color,border-color,box-shadow,transform] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-45';

export const btnPrimary = `${btnBase} h-12 px-5 bg-brand-600 text-white shadow-xs hover:bg-brand-700 active:bg-brand-800`;
export const btnSecondary = `${btnBase} h-12 px-4 border border-line-strong bg-surface text-ink shadow-xs hover:bg-subtle`;
export const btnGhost = `${btnBase} h-11 px-3 text-ink-soft hover:bg-subtle`;
export const btnDanger = `${btnBase} h-12 px-4 border border-danger-200 bg-surface text-danger-700 hover:bg-danger-50`;
export const btnDangerSolid = `${btnBase} h-12 px-5 bg-danger-600 text-white shadow-xs hover:bg-danger-700`;
/** Small icon-over-label button for a row of 3–4 actions (receipt Print / WhatsApp / Email / Image). 56px tall. */
export const btnTile = `${btnBase} h-14 min-w-0 flex-col gap-0.5! px-1 border border-line-strong bg-surface text-ink text-caption! font-medium! hover:bg-subtle`;
/** Shorter secondary / danger buttons for a second row under tiles (44px, 14px text). */
export const btnSecondarySm = `${btnBase} h-11 px-3 border border-line-strong bg-surface text-ink text-body-sm! hover:bg-subtle`;
export const btnDangerSm = `${btnBase} h-11 px-3 border border-danger-200 bg-surface text-danger-700 text-body-sm! hover:bg-danger-50`;
export const btnIcon =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink-soft transition-colors hover:bg-subtle active:bg-line disabled:opacity-40';

/** Text action (Lihat semua, Ubah, Lupa kata sandi, Pilih semua): brand text, no border, still a 44px target. */
export const btnLink = `${btnBase} h-11 px-2 text-body-sm! text-brand-700 hover:bg-brand-50 disabled:text-faint`;
/** A link inside a sentence (not a button row): underlined brand text. */
export const textLink = 'font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-800';

export const inputBase =
  'h-12 w-full rounded-lg border border-line-input bg-surface px-3.5 text-body text-ink outline-none transition-shadow focus:border-brand-600 focus:ring-[3px] focus:ring-brand-600/15 disabled:cursor-default disabled:border-line disabled:bg-subtle disabled:text-muted disabled:placeholder:text-transparent';
export const labelBase = 'mb-1.5 block text-meta font-semibold text-ink-soft';
/**
 * Form fields in a settings card (Kenny: "field size is not consistent"): one equal-width column per
 * field, two side by side once the card is wide enough. Every input fills its cell; no ad-hoc widths.
 * The card body must be `@container/card` (SettingsSection does this).
 */
export const fieldGrid = 'grid gap-4 @xl/card:grid-cols-2';

export const helperText = 'mt-1.5 text-meta text-muted';
export const sectionTitle = 'text-meta font-semibold text-muted';
export const card = 'rounded-lg border border-line bg-surface';
export const pageTitle = 'text-page font-semibold tracking-[-0.02em] text-ink';

/** Selectable option (variants, quick amounts, presets): square-ish, not pills. */
export const option = (isSelected: boolean): string =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3.5 text-body-sm font-medium transition-colors ${
    isSelected
      ? 'border-brand-600 bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-600'
      : 'border-line-strong bg-surface text-ink-soft hover:bg-subtle'
  }`;

/** Back-compat alias used by older call sites. */
export const chip = option;

export const badgeNeutral = 'inline-flex h-6 items-center rounded-md bg-subtle px-2 text-caption font-semibold text-ink-soft';
export const badgeWarn = 'inline-flex h-6 items-center rounded-md bg-warn-50 px-2 text-caption font-semibold text-warn-700';
export const badgeBrand = 'inline-flex h-6 items-center rounded-md bg-brand-50 px-2 text-caption font-semibold text-brand-700';
export const badgeDanger = 'inline-flex h-6 items-center rounded-md bg-danger-50 px-2 text-caption font-semibold text-danger-700';

/** Pikul's signature: the dashed thermal-receipt rule, drawn only above (or under) a money total. Add a side, e.g. `border-t`. */
export const receiptRule = 'border-dashed border-line-strong';
