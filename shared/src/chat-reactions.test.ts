import { describe, expect, it } from 'vitest';
import { applyReaction, isMessageReaction, MESSAGE_REACTIONS, myReaction, orderReactions, toggledReaction } from './chat-reactions.js';

describe('message reactions', () => {
  it('offers six emoji and knows them', () => {
    expect(MESSAGE_REACTIONS).toHaveLength(6);
    expect(isMessageReaction('❤️')).toBe(true);
    expect(isMessageReaction('🍎')).toBe(false);
    expect(isMessageReaction(null)).toBe(false);
  });

  it('orders chips by the set and drops empty or unknown ones', () => {
    expect(
      orderReactions([
        { emoji: '👍', count: 2, mine: false },
        { emoji: '🍎', count: 3, mine: false },
        { emoji: '❤️', count: 1, mine: true },
        { emoji: '😢', count: 0, mine: false },
      ]),
    ).toEqual([
      { emoji: '❤️', count: 1, mine: true },
      { emoji: '👍', count: 2, mine: false },
    ]);
  });

  it('puts the reader’s reaction on, swaps it, and takes it off', () => {
    const on = applyReaction([], { was: null, now: '😂', mine: true });
    expect(on).toEqual([{ emoji: '😂', count: 1, mine: true }]);
    const swapped = applyReaction([...on, { emoji: '❤️', count: 2, mine: false }], { was: '😂', now: '❤️', mine: true });
    expect(swapped).toEqual([{ emoji: '❤️', count: 3, mine: true }]);
    expect(applyReaction(swapped, { was: '❤️', now: null, mine: true })).toEqual([{ emoji: '❤️', count: 2, mine: false }]);
  });

  it('counts the reader’s own change once when it is echoed back', () => {
    const shown = applyReaction(undefined, { was: null, now: '👍', mine: true });
    expect(applyReaction(shown, { was: null, now: '👍', mine: true })).toEqual(shown);
  });

  it('applies someone else’s change from what they had', () => {
    const list = [{ emoji: '❤️' as const, count: 2, mine: true }];
    expect(applyReaction(list, { was: null, now: '😮', mine: false })).toEqual([
      { emoji: '❤️', count: 2, mine: true },
      { emoji: '😮', count: 1, mine: false },
    ]);
    expect(applyReaction(list, { was: '❤️', now: null, mine: false })).toEqual([{ emoji: '❤️', count: 1, mine: true }]);
  });

  it('reads and toggles the reader’s reaction', () => {
    const list = [{ emoji: '🙏' as const, count: 1, mine: true }];
    expect(myReaction(list)).toBe('🙏');
    expect(myReaction(undefined)).toBeNull();
    expect(toggledReaction(list, '🙏')).toBeNull();
    expect(toggledReaction(list, '😢')).toBe('😢');
  });
});
