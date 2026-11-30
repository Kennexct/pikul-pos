import { ROUTES } from '../constants';
import { t } from '../i18n';
import type { TourId } from './tours';

/**
 * "Panduan mulai" (ADR-032): four core steps to the first sale, then optional extras. Every tick is derived from
 * the store's data, never from a click, so progress is the same on every device and right after an import.
 */
export interface GuideFacts {
  productCount: number;
  /** QRIS is one of the active payment methods. */
  usesQris: boolean;
  hasQrisImage: boolean;
  /** The register was opened at least once on this device (ADR-017, ADR-026). */
  hasOpenedRegister: boolean;
  /** A sale was finished, including a practice sale that was voided afterwards. */
  hasSale: boolean;
  hasOwnerPin: boolean;
  hasStaff: boolean;
  hasBackup: boolean;
  /** The store was made on this device (not downloaded from the account): only then is it welcomed. */
  isMadeHere: boolean;
}

export type GuideStepId = 'menu' | 'payments' | 'register' | 'sale';
export type GuideExtraId = 'pin' | 'staff' | 'receipt' | 'backup';

export interface GuideStep {
  id: GuideStepId;
  label: string;
  hint: string;
  /** How long it takes, shown next to the label. */
  duration: string;
  action: string;
  to: string;
  tour: TourId;
  /** The action is the tour itself (the practice sale). */
  isTourOnly?: boolean;
  isDone: boolean;
}

export interface GuideExtra {
  id: GuideExtraId;
  label: string;
  hint: string;
  to: string;
  isDone: boolean;
}

export function buildGuideSteps(facts: GuideFacts): GuideStep[] {
  return [
    { id: 'menu', label: t('Tambah produk pertama'), hint: t('Nama dan harga cukup. Foto, varian, dan stok bisa nanti.'), duration: t('2 menit'), action: t('Tambah produk'), to: ROUTES.products, tour: 'product', isDone: facts.productCount > 0 },
    {
      id: 'payments',
      label: t('Atur cara pembayaran'),
      hint: t('Unggah gambar QRIS toko dan pilih cara bayar yang Anda terima.'),
      duration: t('1 menit'),
      action: t('Atur pembayaran'),
      to: `${ROUTES.settings}?tab=payments`,
      tour: 'payments',
      isDone: !facts.usesQris || facts.hasQrisImage,
    },
    { id: 'register', label: t('Buka kasir'), hint: t('Hitung uang di laci sebagai modal awal hari ini.'), duration: t('30 detik'), action: t('Buka kasir'), to: ROUTES.pos, tour: 'register', isDone: facts.hasOpenedRegister },
    {
      id: 'sale',
      label: t('Coba transaksi pertama'),
      hint: t('Kami pandu dari ketuk menu sampai struk. Transaksi latihan bisa dibatalkan setelahnya.'),
      duration: t('1 menit'),
      action: t('Mulai latihan'),
      to: ROUTES.pos,
      tour: 'sale',
      isTourOnly: true,
      isDone: facts.hasSale,
    },
  ];
}

export function buildGuideExtras(facts: GuideFacts): GuideExtra[] {
  return [
    { id: 'pin', label: t('Pasang PIN pemilik'), hint: t('Kunci laporan dan pengaturan dari kasir.'), to: `${ROUTES.settings}?tab=staff`, isDone: facts.hasOwnerPin },
    { id: 'staff', label: t('Tambah staf'), hint: t('Kasir masuk dengan PIN sendiri.'), to: `${ROUTES.settings}?tab=staff`, isDone: facts.hasStaff },
    { id: 'receipt', label: t('Atur struk'), hint: t('Alamat, catatan kaki, dan nomor struk.'), to: `${ROUTES.settings}?tab=store`, isDone: false },
    { id: 'backup', label: t('Cadangkan data'), hint: t('Simpan salinan data toko ke berkas.'), to: `${ROUTES.settings}?tab=backup`, isDone: facts.hasBackup },
  ];
}

export interface GuideProgress {
  done: number;
  total: number;
  isComplete: boolean;
  /** The first step not done yet; undefined when all are done. */
  next: GuideStep | undefined;
}

export function guideProgress(steps: readonly GuideStep[]): GuideProgress {
  const done = steps.filter((s) => s.isDone).length;
  return { done, total: steps.length, isComplete: done === steps.length, next: steps.find((s) => !s.isDone) };
}

/** What this device remembers about the guide, per store (Dexie `meta`, never synced). */
export interface GuideMemory {
  welcomedAt?: string;
  closedAt?: string;
  celebratedAt?: string;
}

export interface GuideVisibility {
  /** First visit of a brand-new store: the welcome sheet. */
  showWelcome: boolean;
  /** The progress strip on Kasir. */
  showStrip: boolean;
  /** Everything done after the guide was used: the "siap jualan" sheet, once. */
  showCelebration: boolean;
}

/** Only the owner sees the guide; a store with menu or sales from before the guide is never welcomed. */
export function guideVisibility(memory: GuideMemory, facts: GuideFacts, progress: GuideProgress, isOwner: boolean): GuideVisibility {
  if (!isOwner) return { showWelcome: false, showStrip: false, showCelebration: false };
  const isFresh = facts.isMadeHere && facts.productCount === 0 && !facts.hasSale;
  return {
    showWelcome: !memory.welcomedAt && !memory.closedAt && isFresh,
    showStrip: !memory.closedAt && !progress.isComplete && Boolean(memory.welcomedAt),
    showCelebration: progress.isComplete && Boolean(memory.welcomedAt) && !memory.celebratedAt && !memory.closedAt,
  };
}
