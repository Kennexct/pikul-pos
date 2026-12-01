import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { localDb } from '../db/localDb';
import { ensureLocalStore } from './bootstrap';
import { guideKey, loadGuideFacts, markTutorialStarted, readGuideMemory } from './setupGuide';


beforeEach(async () => {
  await localDb.delete();
  await localDb.open();
});

describe('first-run tutorial data (ADR-034)', () => {
  it('reads a new store as not started, and remembers the tutorial per store', async () => {
    const { store } = await ensureLocalStore();
    const facts = await loadGuideFacts(store.id);
    expect(facts).toMatchObject({ productCount: 0, hasSale: false, hasOpenedRegister: false, usesQris: true, hasQrisImage: false, isMadeHere: true });

    expect(await readGuideMemory(store.id)).toEqual({});
    await markTutorialStarted(store.id);
    expect((await readGuideMemory(store.id)).startedAt).toEqual(expect.any(String));
    expect((await localDb.meta.get(guideKey('other')))?.value).toBeUndefined();
  });

  it('counts a merchant who saw the earlier welcome sheet as started', async () => {
    const { store } = await ensureLocalStore();
    await localDb.meta.put({ key: guideKey(store.id), value: JSON.stringify({ welcomedAt: '2026-11-30T10:00:00Z' }) });
    expect(await readGuideMemory(store.id)).toEqual({ startedAt: '2026-11-30T10:00:00Z' });
  });
});
