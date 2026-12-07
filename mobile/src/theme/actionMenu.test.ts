import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
import { chosenAction, menuActions, orderActions, type SheetAction } from './actionSheet';

const actions: SheetAction[] = [
  { label: 'Block', destructive: true, symbol: 'hand.raised', onPress: vi.fn() },
  { label: 'Share profile', symbol: 'square.and.arrow.up', onPress: vi.fn() },
  { label: 'Report', onPress: vi.fn() },
];

describe('a ⋯ in the system’s own menu', () => {
  const ordered = orderActions(actions);

  it('lists the actions in the order the sheet does, destructive ones last and in red', () => {
    expect(menuActions(ordered, 'ios')).toEqual([
      { id: '0', title: 'Share profile', image: 'square.and.arrow.up' },
      { id: '1', title: 'Report' },
      { id: '2', title: 'Block', attributes: { destructive: true }, image: 'hand.raised' },
    ]);
  });

  it('draws pictures on iOS only, since Android’s menus show none', () => {
    expect(menuActions(ordered, 'android').some((a) => 'image' in a)).toBe(false);
  });

  it('runs the action the menu says was chosen, and nothing for a name it never gave', () => {
    expect(chosenAction(ordered, '2')?.label).toBe('Block');
    expect(chosenAction(ordered, '0')?.label).toBe('Share profile');
    expect(chosenAction(ordered, '9')).toBeUndefined();
    expect(chosenAction(ordered, 'x')).toBeUndefined();
    expect(chosenAction(ordered, '')).toBeUndefined();
  });
});
