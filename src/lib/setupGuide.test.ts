import { describe, expect, it } from 'vitest';
import { HELP_TOPIC_IDS, HELP_TOPICS, INTRO_CARDS, searchHelp } from '../content/help';
import { buildGuideSteps, guideProgress, guideVisibility, type GuideFacts } from './setupGuide';
import { TOURS } from './tours';

const fresh: GuideFacts = { productCount: 0, usesQris: true, hasQrisImage: false, hasOpenedRegister: false, hasSale: false, hasOwnerPin: false, hasStaff: false, hasBackup: false, isMadeHere: true };
const ready: GuideFacts = { ...fresh, productCount: 3, hasQrisImage: true, hasOpenedRegister: true, hasSale: true };

describe('setup guide (ADR-032)', () => {
  it('has four steps, ticked from the data', () => {
    expect(buildGuideSteps(fresh).map((s) => s.id)).toEqual(['menu', 'payments', 'register', 'sale']);
    expect(guideProgress(buildGuideSteps(fresh))).toMatchObject({ done: 0, total: 4, isComplete: false });
    expect(guideProgress(buildGuideSteps(fresh)).next?.id).toBe('menu');
    expect(guideProgress(buildGuideSteps({ ...fresh, productCount: 1 })).next?.id).toBe('payments');
    expect(guideProgress(buildGuideSteps(ready)).isComplete).toBe(true);
  });

  it('counts payments done without QRIS, or with a QRIS image', () => {
    const payments = (facts: GuideFacts) => buildGuideSteps(facts).find((s) => s.id === 'payments')?.isDone;
    expect(payments(fresh)).toBe(false);
    expect(payments({ ...fresh, usesQris: false })).toBe(true);
    expect(payments({ ...fresh, hasQrisImage: true })).toBe(true);
  });

  it('welcomes only the owner of a brand-new store, once', () => {
    const progress = guideProgress(buildGuideSteps(fresh));
    expect(guideVisibility({}, fresh, progress, true)).toEqual({ showWelcome: true, showStrip: false, showCelebration: false });
    expect(guideVisibility({}, fresh, progress, false).showWelcome).toBe(false);
    expect(guideVisibility({}, { ...fresh, productCount: 5 }, progress, true).showWelcome).toBe(false);
    expect(guideVisibility({}, { ...fresh, isMadeHere: false }, progress, true).showWelcome).toBe(false);
    expect(guideVisibility({ welcomedAt: 'x' }, fresh, progress, true)).toEqual({ showWelcome: false, showStrip: true, showCelebration: false });
    expect(guideVisibility({ welcomedAt: 'x', closedAt: 'y' }, fresh, progress, true).showStrip).toBe(false);
  });

  it('celebrates once when everything is done', () => {
    const done = guideProgress(buildGuideSteps(ready));
    expect(guideVisibility({ welcomedAt: 'x' }, ready, done, true)).toEqual({ showWelcome: false, showStrip: false, showCelebration: true });
    expect(guideVisibility({ welcomedAt: 'x', celebratedAt: 'z' }, ready, done, true).showCelebration).toBe(false);
  });

  it('gives every step a tour with a closing card for the practice sale', () => {
    for (const step of buildGuideSteps(fresh)) expect(TOURS[step.tour].steps.length).toBeGreaterThanOrEqual(2);
    expect(TOURS.sale.steps.at(-1)?.isPracticeEnd).toBe(true);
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
