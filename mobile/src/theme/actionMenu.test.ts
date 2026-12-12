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

describe('a ⋯ with its actions in groups', () => {
  const grouped = orderActions([
    { label: 'Block', destructive: true, group: 2, onPress: vi.fn() },
    { label: 'Copy link', symbol: 'link', onPress: vi.fn() },
    { label: 'Not interested', group: 1, onPress: vi.fn() },
    { label: 'Report', group: 2, onPress: vi.fn() },
  ]);

  it('orders group by group, the destructive ones last within each', () => {
    expect(grouped.map((a) => a.label)).toEqual(['Copy link', 'Not interested', 'Report', 'Block']);
  });

  it('draws each group as its own inline section on iOS, still naming each action by its place', () => {
    expect(menuActions(grouped, 'ios')).toEqual([
      { id: 'group-0', title: '', displayInline: true, subactions: [{ id: '0', title: 'Copy link', image: 'link' }] },
      { id: 'group-1', title: '', displayInline: true, subactions: [{ id: '1', title: 'Not interested' }] },
      {
        id: 'group-2',
        title: '',
        displayInline: true,
        subactions: [
          { id: '2', title: 'Report' },
          { id: '3', title: 'Block', attributes: { destructive: true } },
        ],
      },
    ]);
    expect(chosenAction(grouped, '3')?.label).toBe('Block');
  });

  it('keeps one plain list on Android, whose menus have no sections', () => {
    expect(menuActions(grouped, 'android').map((a) => a.id)).toEqual(['0', '1', '2', '3']);
  });
});
