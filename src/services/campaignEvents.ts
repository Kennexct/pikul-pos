import { version } from '../../package.json';
import { localDb } from '../db/localDb';
import { uuidv7 } from '../lib/id';
import { deviceKind, visitorId } from '../lib/campaignDevice';
import type { CampaignEventRow } from '../types';
import { ApiError, BILLING_ENABLED, hasRefreshToken, postCampaignEvents } from './account';

/**
 * Campaign pop-up events (ADR-035). Recording only writes to IndexedDB and never waits on the network, so it can
 * run offline (the register pop-up) and never touches selling. Sending happens in the background with the daily
 * totals triggers; a sent batch is deleted, a failed one waits for the next try.
 */
export const MAX_QUEUED = 500;
export const BATCH = 100;
export const MAX_AGE_MS = 60 * 86_400_000;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/** Queues one event. Never throws. */
export async function recordCampaignEvent(campaignId: string, surface: CampaignEventRow['surface'], kind: CampaignEventRow['kind'], at = Date.now()): Promise<void> {
  try {
    await localDb.campaignEvents.put({ id: uuidv7(), campaignId, surface, kind, at });
    const extra = (await localDb.campaignEvents.count()) - MAX_QUEUED;
    if (extra > 0) await localDb.campaignEvents.bulkDelete(await localDb.campaignEvents.orderBy('at').limit(extra).primaryKeys());
  } catch {
    return; // storage blocked or full: this view simply is not counted
  }
  // Clicks and closes usually end the pop-up: send soon if online, so the console is close to live.
  if (kind !== 'impression' && flushTimer === null && typeof window !== 'undefined') {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void sendCampaignEvents();
    }, 3_000);
  }
}

let running = false;

/** Sends queued events, oldest first, in batches. Returns how many were sent. */
export async function sendCampaignEvents(now = Date.now()): Promise<number> {
  if (running || !BILLING_ENABLED || !hasRefreshToken() || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0;
  running = true;
  let sent = 0;
  try {
    await localDb.campaignEvents.where('at').below(now - MAX_AGE_MS).delete();
    for (let round = 0; round < MAX_QUEUED / BATCH; round++) {
      const rows = await localDb.campaignEvents.orderBy('at').limit(BATCH).toArray();
      if (rows.length === 0) break;
      try {
        await postCampaignEvents({ appVersion: version, device: deviceKind(), visitorId: visitorId(), events: rows });
      } catch (e) {
        // 400 = this batch can never be accepted (bad shape): drop it rather than block the queue. Anything else waits.
        if (!(e instanceof ApiError && e.status === 400)) break;
      }
      await localDb.campaignEvents.bulkDelete(rows.map((r) => r.id));
      sent += rows.length;
    }
  } catch {
    /* IndexedDB unavailable: try again next time */
  } finally {
    running = false;
  }
  return sent;
}
