import { describe, expect, it } from 'vitest';
import { HELP_TOPIC_IDS, HELP_TOPICS, INTRO_CARDS, searchHelp } from '../content/help';
import { pendingTours, shouldAutoStart, TUTORIAL, type GuideFacts } from './setupGuide';
import { TOURS } from './tours';
import { reopenStep } from '../components/Guide/CoachMark';

const fresh: GuideFacts = { productCount: 0, usesQris: true, hasQrisImage: false, hasOpenedRegister: false, hasSale: false, isMadeHere: true };
const ready: GuideFacts = { ...fresh, productCount: 3, hasQrisImage: true, hasOpenedRegister: true, hasSale: true };

describe('first-run tutorial (ADR-034)', () => {
  it('runs the four tours in order, skipping what the store has done', () => {
    expect(pendingTours(fresh)).toEqual(['product', 'payments', 'register', 'sale']);
    expect(pendingTours({ ...fresh, productCount: 1 })).toEqual(['payments', 'register', 'sale']);
    expect(pendingTours({ ...fresh, usesQris: false })).toEqual(['product', 'register', 'sale']);
    expect(pendingTours({ ...fresh, hasQrisImage: true, hasOpenedRegister: true })).toEqual(['product', 'sale']);
    expect(pendingTours(ready)).toEqual([]);
  });

  it('starts by itself only for the owner of a brand-new store, once', () => {
    expect(shouldAutoStart({}, fresh, true)).toBe(true);
    expect(shouldAutoStart({}, fresh, false)).toBe(false);
    expect(shouldAutoStart({ startedAt: 'x' }, fresh, true)).toBe(false);
    expect(shouldAutoStart({}, { ...fresh, productCount: 5 }, true)).toBe(false);
    expect(shouldAutoStart({}, { ...fresh, isMadeHere: false }, true)).toBe(false);
  });

  it('gives every tour at least two steps and ends the practice sale with its closing card', () => {
    for (const id of TUTORIAL) expect(TOURS[id].steps.length).toBeGreaterThanOrEqual(2);
    expect(TOURS.sale.steps.at(-1)?.isPracticeEnd).toBe(true);
  });

  it('goes back to the step that opens a closed pop-up', () => {
    expect(reopenStep(TOURS.register.steps, 1)).toBe(0);
    expect(reopenStep(TOURS.register.steps, 2)).toBe(0);
    expect(reopenStep(TOURS.product.steps, 3)).toBe(0);
    expect(reopenStep(TOURS.sale.steps, 2)).toBe(1);
    expect(reopenStep(TOURS.register.steps, 0)).toBeNull();
  });
});

describe('help content', () => {
  it('has a complete entry for every topic and four intro cards', () => {
    expect(HELP_TOPICS.map((t) => t.id)).toEqual([...HELP_TOPIC_IDS]);
    for (const topic of HELP_TOPICS) {
      expect(topic.title.length).toBeGreaterThan(3);
      expect(topic.summary.length).toBeGreaterThan(20);
      expect(topic.steps.length).toBeGreaterThanOrEqual(2);
      expect(topic.notes.length).toBeGreaterThanOrEqual(1);
    }
    expect(INTRO_CARDS).toHaveLength(4);
  });

  it('finds topics by any word, in any order, including keywords', () => {
    expect(searchHelp('refund').map((t) => t.id)).toContain('riwayat');
    expect(searchHelp('hutang').map((t) => t.id)).toEqual(expect.arrayContaining(['simpan', 'pelanggan']));
    expect(searchHelp('laci selisih').map((t) => t.id)).toEqual(['kas']);
    expect(searchHelp('  ')).toHaveLength(HELP_TOPIC_IDS.length);
    expect(searchHelp('zzzz')).toEqual([]);
  });
});
