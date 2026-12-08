// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { StyleSheet } from 'react-native';
import { MESSAGE_REACTIONS } from '@kurda/shared';
import { ACTION_ROW, ACTIONS_WIDTH, BAR_HEIGHT, BAR_WIDTH, placeMenu } from './MessageMenu';
import { messageA11y, messageActions } from './messageOptions';

const t = (key: string, vars?: Record<string, string | number>) => (vars?.emoji ? `${key}:${vars.emoji}` : key);

describe('where a held message’s menu goes', () => {
  const screen = { width: 390, top: 59, bottom: 800 };
  const bubble = { x: 150, y: 400, width: 200, height: 44 };

  it('leaves the message where it was held, the bar over it and the actions under it', () => {
    const at = placeMenu({ anchor: bubble, side: 'right', ...screen, bar: true, rows: 2 });
    expect(at.previewTop).toBe(400);
    expect(at.barTop).toBe(400 - BAR_HEIGHT - 8);
    expect(at.actionsTop).toBe(400 + 44 + 8);
    // Lined up with the bubble's outer edge.
    expect(at.bar).toEqual({ right: 40 });
    expect(at.actions).toEqual({ right: 40 });
  });

  it('moves the whole menu down from under the status bar, and up from over the keyboard', () => {
    const high = placeMenu({ anchor: { ...bubble, y: 70 }, side: 'left', ...screen, bar: true, rows: 1 });
    expect(high.barTop).toBe(59);
    expect(high.previewTop).toBe(59 + BAR_HEIGHT + 8);
    const low = placeMenu({ anchor: { ...bubble, y: 760 }, side: 'left', ...screen, bar: true, rows: 3 });
    const actionsHeight = 3 * ACTION_ROW + 2 * StyleSheet.hairlineWidth + 12;
    expect(low.actionsTop + actionsHeight).toBeCloseTo(800);
  });

  it('keeps the bar and the actions on screen, however close the message is to an edge', () => {
    const left = placeMenu({ anchor: { x: 300, y: 400, width: 80, height: 44 }, side: 'left', ...screen, bar: true, rows: 1 });
    expect(left.bar).toEqual({ left: 390 - 8 - BAR_WIDTH });
    expect(left.actions).toEqual({ left: 390 - 8 - ACTIONS_WIDTH });
    const right = placeMenu({ anchor: { x: 2, y: 400, width: 80, height: 44 }, side: 'right', ...screen, bar: true, rows: 1 });
    expect(right.bar).toEqual({ right: 390 - 8 - BAR_WIDTH });
  });

  it('shows a message too tall for the screen from its start, with room for the rest', () => {
    const at = placeMenu({ anchor: { ...bubble, y: 20, height: 2000 }, side: 'right', ...screen, bar: true, rows: 2 });
    expect(at.barTop).toBe(59);
    expect(at.previewHeight).toBeLessThan(2000);
    expect(at.actionsTop + 2 * ACTION_ROW + StyleSheet.hairlineWidth + 12).toBeCloseTo(800);
  });

  it('leaves no room for a bar where there are no reactions to offer', () => {
    const at = placeMenu({ anchor: bubble, side: 'right', ...screen, bar: false, rows: 1 });
    expect(at.previewTop).toBe(400);
    expect(at.barTop).toBe(400);
  });
});

describe('a message’s options for screen readers', () => {
  it('lists a reaction each, the reader’s own as one to take off, then Copy and Report', () => {
    const onReact = vi.fn();
    const onReport = vi.fn();
    const a11y = messageA11y(t, { words: 'Silav', react: { mine: '😂', onReact }, onReport });
    expect(a11y.accessibilityActions!.map((a) => a.label)).toEqual([
      ...MESSAGE_REACTIONS.map((e) => (e === '😂' ? 'chat.reactions.remove:😂' : `chat.reactions.with:${e}`)),
      'chat.copy',
      'moderation.report',
    ]);
    const act = (name: string) => a11y.onAccessibilityAction!({ nativeEvent: { actionName: name } } as never);
    act('react ❤️');
    expect(onReact).toHaveBeenLastCalledWith('❤️');
    act('react 😂');
    expect(onReact).toHaveBeenLastCalledWith(null);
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
