// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { MESSAGE_MARKS } from '@kurda/shared';
import { ACTION_ROW, ACTIONS_WIDTH, atRest, placeMenu } from '../theme/HeldMenu';
import { barStart, reactionBar } from './MessageMenu';
import { messageA11y, messageActions } from './messageOptions';

const t = (key: string, vars?: Record<string, string | number>) => (vars?.emoji ? `${key}:${vars.emoji}` : key);

const REACTION_BAR = reactionBar(390);

describe('where a held message’s menu goes', () => {
  const screen = { width: 390, top: 59, bottom: 800 };
  const bubble = { x: 150, y: 400, width: 200, height: 44 };

  it('leaves the message where it was held, the bar over it and the actions under it', () => {
    const at = placeMenu({ anchor: bubble, side: 'right', ...screen, bar: REACTION_BAR, rows: 2 });
    expect(at.previewTop).toBe(400);
    expect(at.barTop).toBe(400 - REACTION_BAR.height - 8);
    expect(at.actionsTop).toBe(400 + 44 + 8);
    // The actions line up with the bubble's outer edge; the bar goes across the screen.
    expect(at.actions).toEqual({ right: 40 });
    expect(at.bar).toEqual({ right: 8 });
  });

  it('moves the whole menu down from under the status bar, and up from over the keyboard', () => {
    const high = placeMenu({ anchor: { ...bubble, y: 70 }, side: 'left', ...screen, bar: REACTION_BAR, rows: 1 });
    expect(high.barTop).toBe(59);
    expect(high.previewTop).toBe(59 + REACTION_BAR.height + 8);
    const low = placeMenu({ anchor: { ...bubble, y: 760 }, side: 'left', ...screen, bar: REACTION_BAR, rows: 3 });
    const actionsHeight = 3 * ACTION_ROW + 12;
    expect(low.actionsTop + actionsHeight).toBeCloseTo(800);
  });

  it('keeps the bar and the actions on screen, however close the message is to an edge', () => {
    const left = placeMenu({ anchor: { x: 300, y: 400, width: 80, height: 44 }, side: 'left', ...screen, bar: REACTION_BAR, rows: 1 });
    expect(left.bar).toEqual({ left: 390 - 8 - REACTION_BAR.width });
    expect(left.actions).toEqual({ left: 390 - 8 - ACTIONS_WIDTH });
    const right = placeMenu({ anchor: { x: 2, y: 400, width: 80, height: 44 }, side: 'right', ...screen, bar: REACTION_BAR, rows: 1 });
    expect(right.bar).toEqual({ right: 390 - 8 - REACTION_BAR.width });
  });

  it('shows a message too tall for the screen from its start, with room for the rest', () => {
    const at = placeMenu({ anchor: { ...bubble, y: 20, height: 2000 }, side: 'right', ...screen, bar: REACTION_BAR, rows: 2 });
    expect(at.barTop).toBe(59);
    expect(at.previewHeight).toBeLessThan(2000);
    expect(at.actionsTop + 2 * ACTION_ROW + 12).toBeCloseTo(800);
  });

  it('leaves no room for a bar where there are no reactions to offer', () => {
    const at = placeMenu({ anchor: bubble, side: 'right', ...screen, bar: null, rows: 1 });
    expect(at.previewTop).toBe(400);
    expect(at.barTop).toBe(400);
  });

  it('puts the actions over a card where they fit there, and under it near the top', () => {
    const card = { x: 12, y: 400, width: 178, height: 240 };
    const over = placeMenu({ anchor: card, side: 'left', ...screen, bar: null, rows: 3, over: true });
    expect(over.over).toBe(true);
    expect(over.previewTop).toBe(400);
    expect(over.actionsTop + 3 * ACTION_ROW + 12).toBeCloseTo(392);
    const under = placeMenu({ anchor: { ...card, y: 120 }, side: 'left', ...screen, bar: null, rows: 3, over: true });
    expect(under.over).toBe(false);
    expect(under.previewTop).toBe(120);
    expect(under.actionsTop).toBe(120 + 240 + 8);
  });
});

describe('the bar of reactions', () => {
  const ENDS = 12;
  it('cuts one reaction in half at the edge where they do not all fit, so it is seen to go on', () => {
    for (const width of [320, 360, 390, 430]) {
      const { width: bar, pitch } = reactionBar(width);
      expect(bar).toBe(width - 16);
      expect(pitch).toBeGreaterThanOrEqual(44);
      expect(((bar - ENDS / 2) / pitch) % 1).toBeCloseTo(0.5);
    }
  });

  it('is as wide as its reactions where they do', () => {
    const { width, pitch } = reactionBar(820);
    expect(pitch).toBe(52);
    expect(width).toBe(52 * MESSAGE_MARKS.length + ENDS);
  });
});

describe('where the bar starts', () => {
  const bar = reactionBar(390);
  const end = bar.pitch * MESSAGE_MARKS.length + 12 - bar.width;
  it('is its beginning, at the right where reading goes right to left', () => {
    expect(barStart(null, bar, false)).toBe(0);
    expect(barStart(null, bar, true)).toBeCloseTo(end);
    expect(barStart('😍', bar, false)).toBe(0);
    expect(barStart('😍', bar, true)).toBeCloseTo(end);
  });

  it('is as far on as shows the reader’s own reaction whole', () => {
    for (const rtl of [false, true]) {
      for (const [i, mark] of MESSAGE_MARKS.entries()) {
        const left = 6 + (rtl ? MESSAGE_MARKS.length - 1 - i : i) * bar.pitch;
        const at = barStart(mark, bar, rtl);
        expect(left).toBeGreaterThanOrEqual(at);
        expect(left + bar.pitch).toBeLessThanOrEqual(at + bar.width);
      }
    }
  });

  it('is nowhere else on a screen that shows them all', () => {
    expect(barStart('🙏', reactionBar(820), false)).toBeCloseTo(0);
    expect(barStart('🙏', reactionBar(820), true)).toBeCloseTo(0);
  });
});

describe('a message measured while it sinks under the finger', () => {
  it('is lifted out where it stands at rest, at its own size and a point more', () => {
    // A row 300 wide from 10, sunk to 97 % round its middle, with a bubble 200 wide 36 in from its left end.
    const row = { x: 14.5, y: 100.6, width: 291, height: 38.8 };
    const seen = { x: 14.5 + 36 * 0.97, y: 100.6, width: 194, height: 38.8 };
    const at = atRest(seen, row, { width: 200, height: 40 }, 'left');
    expect(at.x).toBeCloseTo(46);
    expect(at.y).toBeCloseTo(100);
    expect(at.width).toBeCloseTo(201);
    expect(at.height).toBeCloseTo(40);
    expect(atRest(seen, row, { width: 200, height: 40 }, 'right').x).toBeCloseTo(45);
  });
});

describe('a message’s options for screen readers', () => {
  it('lists the message it answers, Reply, Copy and Report, then a reaction each, the reader’s own as one to take off', () => {
    const onPick = vi.fn();
    const onReply = vi.fn();
    const onQuote = vi.fn();
    const onReport = vi.fn();
    const a11y = messageA11y(t, { onQuote, onReply, words: 'Silav', react: { mine: '😂', mineFace: null, onPick, onFaceGone: () => undefined }, onReport });
    expect(a11y.accessibilityActions!.map((a) => a.label)).toEqual([
      'chat.quote.show',
      'chat.reply',
      'chat.copy',
      'moderation.report',
      ...MESSAGE_MARKS.map((e) => (e === 'now' ? 'roj.face.now' : e === '😂' ? 'chat.reactions.remove:😂' : `chat.reactions.with:${e}`)),
    ]);
    const act = (name: string) => a11y.onAccessibilityAction!({ nativeEvent: { actionName: name } } as never);
    act('react ❤️');
    expect(onPick).toHaveBeenLastCalledWith('❤️');
    act('reply');
    expect(onReply).toHaveBeenCalledOnce();
    act('original');
    expect(onQuote).toHaveBeenCalledOnce();
    act('report');
    expect(onReport).toHaveBeenCalledOnce();
  });

  it('offers Unsend on the reader’s own words, and nothing on a message with nothing to offer', () => {
    expect(messageActions(t, { words: 'Silav', onUnsend: () => undefined }).map((a) => [a.key, a.destructive === true])).toEqual([
      ['copy', false],
      ['unsend', true],
    ]);
    expect(messageA11y(t, { words: '' })).toEqual({});
  });
});
