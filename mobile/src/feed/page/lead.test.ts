import { describe, expect, it } from 'vitest';
import { written } from '../testing/written';
import { leadOf, leads, type LeadPage } from './lead';

const post = (id: string, over: Parameters<typeof written>[1] = {}): LeadPage => {
  const item = written(id, over);
  return { type: 'post', key: item.key, post: { ...item, words: { text: item.excerpt ?? null, goesOn: false } } };
};
const poll = { choices: [{ text: 'Reş', votes: null }, { text: 'Kesk', votes: null }], voters: 0, endsAt: '2026-12-25T10:00:00Z', ended: false, mine: null, canVote: true };

describe('what stands under today', () => {
  it('is the first post where there is room for its buttons and a few large words', () => {
    expect(leadOf([post('a'), post('b')], 420)).toBe(0);
    expect(leadOf([post('a'), post('b')], 260)).toBe(-1);
  });

  it('is the next one that fits where the first ask for more room, but none that would only come later', () => {
    expect(leadOf([post('a', { poll }), post('b')], 420)).toBe(1);
    const polls = Array.from({ length: 8 }, (_, i) => post(`p${i}`, { poll }));
    expect(leadOf([...polls.slice(0, 5), post('d')], 420)).toBe(5);
    expect(leadOf([...polls, post('d')], 420)).toBe(-1);
  });

  it('is never somebody’s day, which wants the whole screen', () => {
    const day = { type: 'day', key: 'day:r' } as LeadPage;
    expect(leadOf([day, post('a')], 700)).toBe(1);
  });

  it('is where the posts will come while they are on their way, and not an empty wall that does not fit', () => {
    expect(leadOf([{ type: 'state', key: 'state', loading: true }], 260)).toBe(0);
    expect(leadOf([{ type: 'state', key: 'state', loading: false }], 320)).toBe(-1);
    expect(leads(320)).toBe(true);
  });
});
