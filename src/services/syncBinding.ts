import { localDb } from '../db/localDb';
import { isCountedSale } from '../lib/reports';
import type { Id } from '../types';
import { accountApi, ApiError, BILLING_ENABLED, hasRefreshToken, loadStoredPass } from './account';
import { findLocalStore, updateStore, type BootstrapResult } from './bootstrap';
import { localPhone } from './storeSetup';
import { avoidReceiptCodes, getDeviceId } from './device';
import { deviceHello } from './deviceHello';
import { enqueueAll, getBinding, outcomeOf, setBinding, syncNow, type SyncOutcome } from './sync';

/** Which store this device uses after sign-in (ADR-025, spec §3). */

export interface StoreFacts {
  name: string;
  products: number;
  orders: number;
  lastSaleAt: string | null;
}

export interface ServerStore {
  storeId: Id | null;
  summary: StoreFacts | null;
  /** What the merchant typed at sign-up (ADR-023, ADR-030). Older servers send only the name. */
  profile: { storeName: string; phone?: string; address?: string };
}
export interface SetupProfile {
  storeName: string;
  phone: string;
  address: string;
}
const NO_PROFILE: SetupProfile = { storeName: '', phone: '', address: '' };

export type BootDecision =
  | { kind: 'ready' }
  | { kind: 'setup'; profile: SetupProfile }
  | { kind: 'download'; storeId: Id }
  | { kind: 'choose'; local: StoreFacts; remote: StoreFacts; remoteStoreId: Id }
  | { kind: 'otherAccount'; local: StoreFacts }
  | { kind: 'needOnline' };

export interface SyncDevice {
  deviceId: Id;
  /** The name to show: the owner's, else browser and system ("Chrome · Android"). */
  name: string;
  /** The owner gave this name. */
  named?: boolean;
  autoName?: string;
  /** Opened in a private / incognito window: its data goes when the browser closes. */
  privateMode?: boolean;
  receiptCode: string;
  firstSeen: number;
  lastSeen: number;
  appVersion: string;
}

export const DEVICES_KEY = 'sync.devices';

export async function accountId(): Promise<Id | null> {
  return (await loadStoredPass())?.sub ?? null;
}

const hello = deviceHello;

export const fetchServerStore = () => accountApi<ServerStore>('GET', '/api/sync/store', undefined, true);

/** Counts for the choice screen, from this device's database. */
export async function localFacts(found: BootstrapResult): Promise<StoreFacts> {
  const storeId = found.store.id;
  const products = await localDb.products.where('storeId').equals(storeId).filter((p) => !p.deletedAt).count();
  const sales = await localDb.orders.where('storeId').equals(storeId).filter(isCountedSale).toArray();
  const lastSaleAt = sales.map((o) => o.createdAt).sort().at(-1) ?? null;
  return { name: found.store.name, products, orders: sales.length, lastSaleAt };
}

/** Saves the device list and moves off a receipt code an earlier device already uses. */
export async function rememberDevices(devices: SyncDevice[]): Promise<void> {
  const me = await getDeviceId();
  const mine = devices.find((d) => d.deviceId === me);
  const taken = new Set(devices.filter((d) => d.deviceId !== me && (!mine || d.firstSeen < mine.firstSeen)).map((d) => d.receiptCode));
  await avoidReceiptCodes(taken);
  await localDb.meta.put({ key: DEVICES_KEY, value: JSON.stringify(devices) });
}

export async function cachedDevices(): Promise<SyncDevice[]> {
  try {
    return JSON.parse((await localDb.meta.get(DEVICES_KEY))?.value ?? '[]') as SyncDevice[];
  } catch {
    return [];
  }
}

/**
 * Ties the account to this device's store when the account has none (or already has this one), then queues
 * everything for upload the first time. Returns 'mismatch' when the account already has another store.
 */
export async function claimStore(found: BootstrapResult, account: Id): Promise<'claimed' | 'mismatch'> {
  try {
    const r = await accountApi<{ devices: SyncDevice[] }>('POST', '/api/sync/claim', { storeId: found.store.id, ...(await hello()) }, true);
    const before = await getBinding();
    await setBinding({ accountId: account, storeId: found.store.id });
    if (!before || before.storeId !== found.store.id || before.accountId !== account) await enqueueAll();
    await rememberDevices(r.devices);
    return 'claimed';
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) return 'mismatch';
    throw error;
  }
}

/**
 * A store made on this device before signing up gets the sign-up phone and address where it has none (ADR-030),
 * so Settings → Profil toko shows what was typed at sign-up. Never overwrites what the merchant set.
 */
export async function fillStoreContact(found: BootstrapResult, profile: SetupProfile): Promise<void> {
  const { store } = found;
  const phone = store.phone.trim() ? store.phone : localPhone(profile.phone);
  const address = store.address.trim() ? store.address : profile.address.trim();
  if (phone !== store.phone || address !== store.address) await updateStore({ ...store, phone, address });
}

/** Decides what the app shows after sign-in. Offline with a store on the device → just sell. */
export async function decideBoot(found: BootstrapResult | null): Promise<BootDecision> {
  if (!BILLING_ENABLED || !hasRefreshToken()) return found ? { kind: 'ready' } : { kind: 'setup', profile: NO_PROFILE };
  const account = await accountId();
  const binding = await getBinding();
  if (found && binding && binding.accountId === account && binding.storeId === found.store.id) return { kind: 'ready' };
  if (found && binding && binding.accountId !== account) return { kind: 'otherAccount', local: await localFacts(found) };

  let server: ServerStore;
  try {
    server = await fetchServerStore();
  } catch (error) {
    if (outcomeOf(error) === 'offline') return found ? { kind: 'ready' } : { kind: 'needOnline' };
    throw error;
  }
  const profile = { ...NO_PROFILE, ...server.profile };
  if (!server.storeId) {
    if (!found) return { kind: 'setup', profile };
    await fillStoreContact(found, profile);
    if (account) await claimStore(found, account);
    return { kind: 'ready' };
  }
  if (!found) return { kind: 'download', storeId: server.storeId };
  if (server.storeId === found.store.id) {
    if (account) await claimStore(found, account);
    return { kind: 'ready' };
  }
  const remote = server.summary ?? { name: '', products: 0, orders: 0, lastSaleAt: null };
  return { kind: 'choose', local: await localFacts(found), remote, remoteStoreId: server.storeId };
}

/**
 * The background loop's step: claim if this device's store is not tied to the account yet, then sync.
 * Never throws; never runs while selling waits.
 */
export async function syncTick(): Promise<SyncOutcome> {
  if (!BILLING_ENABLED || !hasRefreshToken()) return 'unbound';
  try {
    if (!(await getBinding())) {
      const found = await findLocalStore();
      const account = await accountId();
      if (!found || !account) return 'unbound';
      if ((await claimStore(found, account)) === 'mismatch') return 'mismatch';
    }
  } catch (error) {
    return outcomeOf(error);
  }
  return syncNow();
}

/** Refreshes the device list (Settings, Kas). Errors leave the cached list. */
export async function refreshDevices(): Promise<SyncDevice[]> {
  if (!(await getBinding())) return cachedDevices(); // not syncing (no account, or an offline-only build): no network call
  try {
    const r = await accountApi<{ devices: SyncDevice[] }>('GET', '/api/sync/devices', undefined, true);
    await rememberDevices(r.devices);
    return r.devices;
  } catch {
    return cachedDevices();
  }
}

export async function renameDevice(deviceId: Id, name: string): Promise<SyncDevice[]> {
  const r = await accountApi<{ devices: SyncDevice[] }>('POST', '/api/sync/devices/name', { deviceId, name }, true);
  await rememberDevices(r.devices);
  return r.devices;
}

/** Takes another device off the account's list (an old phone, a closed incognito window). Store data stays. */
export async function removeDevice(deviceId: Id): Promise<SyncDevice[]> {
  const r = await accountApi<{ devices: SyncDevice[] }>('POST', '/api/sync/devices/remove', { deviceId, self: await getDeviceId() }, true);
  await rememberDevices(r.devices);
  return r.devices;
}
