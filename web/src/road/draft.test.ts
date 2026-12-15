/** The road a visitor builds before their account: kept a day, checked whole when read, forgotten once used. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetRoadDraft, keepRoadDraft, peekRoadDraft } from './draft';

const plan = { name: 'Rojda', title: null, dialect: 'ckb', for: 'family', level: 'some', goal: 20, when: 'breakfast' } as const;

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe('road draft', () => {
  it('keeps a road and reads it back until it is forgotten', () => {
    keepRoadDraft(plan);
    expect(peekRoadDraft()).toEqual(plan);
    expect(peekRoadDraft()).toEqual(plan);
    forgetRoadDraft();
    expect(peekRoadDraft()).toBeNull();
  });

  it('lets a day-old road go', () => {
    vi.useFakeTimers({ now: new Date('2026-12-01T10:00:00Z') });
    keepRoadDraft(plan);
    vi.setSystemTime(new Date('2026-12-02T10:00:01Z'));
    expect(peekRoadDraft()).toBeNull();
  });

  it('refuses anything that is not a sound road', () => {
    localStorage.setItem('hevalo.roadDraft', JSON.stringify({ plan: { ...plan, goal: 25 }, at: Date.now() }));
    expect(peekRoadDraft()).toBeNull();
    localStorage.setItem('hevalo.roadDraft', JSON.stringify({ plan, at: Date.now() + 60_000 }));
    expect(peekRoadDraft()).toBeNull();
    localStorage.setItem('hevalo.roadDraft', '{not json');
    expect(peekRoadDraft()).toBeNull();
  });
});
