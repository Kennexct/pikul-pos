import type { TourId } from './tours';

/**
 * First-run tutorial (ADR-032, revised): right after sign-up the owner is walked through the real screens with
 * coach-marks, one tour after another. No checklist or progress strip; a tour whose job is already done is skipped.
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
  /** The store was made on this device (not downloaded from the account): only then does the tutorial start by itself. */
  isMadeHere: boolean;
}

/** The tutorial's tours, in order. */
export const TUTORIAL: readonly TourId[] = ['product', 'payments', 'register', 'sale'];

const isTourDone: Record<TourId, (facts: GuideFacts) => boolean> = {
  product: (f) => f.productCount > 0,
  payments: (f) => !f.usesQris || f.hasQrisImage,
  register: (f) => f.hasOpenedRegister,
  sale: (f) => f.hasSale,
};

/** The tours still worth showing, in order. */
export const pendingTours = (facts: GuideFacts): TourId[] => TUTORIAL.filter((id) => !isTourDone[id](facts));

/** What this device remembers about the tutorial, per store (Dexie `meta`, never synced). */
export interface GuideMemory {
  /** The tutorial started by itself once. */
  startedAt?: string;
}

/** Starts by itself once, for the owner of a brand-new store made on this device. */
export function shouldAutoStart(memory: GuideMemory, facts: GuideFacts, isOwner: boolean): boolean {
  return isOwner && !memory.startedAt && facts.isMadeHere && facts.productCount === 0 && !facts.hasSale;
}
