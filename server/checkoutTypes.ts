/** An online payment started from the app (ADR-031). Becomes a `payments` ledger row once Midtrans confirms it. */
export type CheckoutStatus = 'pending' | 'paid' | 'failed' | 'expired';

export interface Checkout {
  orderId: string; // PKL-…, sent to Midtrans
  accountId: string;
  planId: string;
  planName: string;
  amount: number; // integer Rupiah, fixed when the checkout starts (promo included)
  days: number;
  status: CheckoutStatus;
  redirectUrl: string;
  paymentType: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface CheckoutRepo {
  createCheckout(c: Checkout): Promise<void>;
  findCheckout(orderId: string): Promise<Checkout | null>;
  listCheckouts(accountId: string, limit: number): Promise<Checkout[]>;
  /** Sets the status. A paid checkout never changes again; returns false then. */
  setCheckoutStatus(orderId: string, status: CheckoutStatus, paymentType: string | null, at: number): Promise<boolean>;
}
