import type { SignupProfile } from './account';
import { DEFAULT_SETUP, STORE_NAME_MAX, type StoreSetup } from './storeSetup';
import type { SetupProfile } from './syncBinding';

/**
 * The store setup that sign-up already answered (ADR-030, ADR-031): name, WhatsApp and address.
 * `fromAccount` is the account's profile from the server (any device); `typed` is what sign-up stored on this device.
 * Returns null when neither has a store name, so the first-time journey asks for one.
 */
export function signupSetup(fromAccount: SetupProfile, typed: SignupProfile): StoreSetup | null {
  const sameSignup = !fromAccount.storeName || fromAccount.storeName === typed.storeName;
  const contact = fromAccount.phone || fromAccount.address || !sameSignup ? fromAccount : typed;
  const name = (fromAccount.storeName || typed.storeName).trim().slice(0, STORE_NAME_MAX);
  if (!name) return null;
  return { ...DEFAULT_SETUP, storeName: name, phone: contact.phone, address: contact.address };
}
