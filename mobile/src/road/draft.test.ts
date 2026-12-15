import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
import type { RoadPlan } from '@kurda/shared';
import { memoryStore } from '../keyboard/deviceStore';
import { forgetRoadDraft, heldRoadDraft, keepRoadDraft, onRoadDraft, readRoadDraft, setDraftStore } from './draft';

const plan: RoadPlan = { name: 'Rojîn', title: null, dialect: 'kmr', for: 'self', level: 'new', goal: 20, when: 'afternoon' };
let store: ReturnType<typeof memoryStore>;

beforeEach(() => {
  store = memoryStore();
  setDraftStore(store);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the road kept before there is an account', () => {
  it('is kept, read back whole, and held for what must decide at once', async () => {
    await keepRoadDraft(plan);
    expect(heldRoadDraft()).toEqual(plan);
    setDraftStore(store);
    expect(heldRoadDraft()).toBeNull();
    expect(await readRoadDraft()).toEqual(plan);
    expect(heldRoadDraft()).toEqual(plan);
  });

  it('is gone once forgotten, and every listener hears each change', async () => {
    const heard: (RoadPlan | null)[] = [];
    const stop = onRoadDraft((p) => heard.push(p));
    await keepRoadDraft(plan);
    await forgetRoadDraft();
    stop();
    await keepRoadDraft(plan);
    expect(heard).toEqual([plan, null]);
    await forgetRoadDraft();
    expect(await readRoadDraft()).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it('is out of date after a day', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-01T10:00:00Z') });
    await keepRoadDraft(plan);
    vi.setSystemTime(new Date('2026-12-02T09:59:00Z'));
    expect(await readRoadDraft()).toEqual(plan);
    vi.setSystemTime(new Date('2026-12-02T10:01:00Z'));
    expect(await readRoadDraft()).toBeNull();
  });

  it('reads a draft kept in the future, after the clock moved back, as out of date', async () => {
    store.data.set('hevalo.roadDraft', JSON.stringify({ plan, at: Date.now() + 60_000 }));
    expect(await readRoadDraft()).toBeNull();
  });

  it('turns away anything that is not a sound road', async () => {
    for (const raw of ['not json', JSON.stringify({ plan: { ...plan, name: '' }, at: Date.now() }), JSON.stringify({ plan, at: 'yesterday' }), 'null']) {
      store.data.set('hevalo.roadDraft', raw);
      expect(await readRoadDraft()).toBeNull();
    }
  });
});
