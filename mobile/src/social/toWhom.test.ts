import { describe, expect, it } from 'vitest';
import { keep } from '../api/kept';
import { KEPT_CHATS } from '../messages/list';
import { findsPerson, recentChats, thoseFirst } from './toWhom';

const people = [
  { userId: 'a', username: 'azad_s', displayName: 'Azad' },
  { userId: 'r', username: 'berfin', displayName: 'Rûken Çiya' },
  { userId: 'z', username: 'zelal', displayName: null },
];
const found = (query: string) => people.filter(findsPerson(query)).map((p) => p.userId);

describe('to whom', () => {
  it('finds a name typed without its accents, by handle, or with nothing typed', () => {
    expect([found('ruken'), found('ciya'), found('@Zel'), found(' '), found('x')]).toEqual([['r'], ['r'], ['z'], ['a', 'r', 'z'], []]);
  });

  it('puts who you write with first and leaves the rest as they stood', () => {
    expect(thoseFirst(people, ['z', 'gone', 'r']).map((p) => p.userId)).toEqual(['z', 'r', 'a']);
  });

  it('takes the chats as last listed, asks when none were, and carries on without them', async () => {
    const asked: string[] = [];
    const answer = (res: unknown) => ({ get: async (path: string) => (asked.push(path), res) }) as never;
    expect(await recentChats(answer({ ok: false, error: { kind: 'network' } }))).toEqual([]);
    expect(await recentChats(answer({ ok: true, data: { conversations: [{ userId: 'z' }] } }))).toEqual(['z']);
    expect(asked).toHaveLength(2);
    keep(KEPT_CHATS, [{ userId: 'a' }]);
    expect(await recentChats(answer(null))).toEqual(['a']);
    expect(asked).toHaveLength(2);
  });
});
