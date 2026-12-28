import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));
import { FlatList, ScrollView, SectionList } from './Scroll';

const row = (): null => null;

describe('what scrolls', () => {
  it('hands the first tap to the button under it while the keyboard is up', () => {
    const all = [ScrollView({}), FlatList({ data: [], renderItem: row }), SectionList({ sections: [], renderItem: row })];
    for (const list of all) expect(list.props).toMatchObject({ keyboardShouldPersistTaps: 'handled' });
  });

  it('leaves a page its own choice', () => {
    expect(ScrollView({ keyboardShouldPersistTaps: 'always' }).props).toMatchObject({ keyboardShouldPersistTaps: 'always' });
  });
});

describe('a row that scrolls sideways', () => {
  it('is as tall as what it holds, so what follows it stays on the screen', () => {
    const own = { marginTop: 8 };
    expect(ScrollView({ horizontal: true, style: own }).props.style).toEqual([{ flexGrow: 0 }, own]);
    expect(FlatList({ horizontal: true, data: [], renderItem: row }).props.style).toEqual([{ flexGrow: 0 }, undefined]);
  });

  it('fills its place when its own style says so, as the reactions over a held message do', () => {
    const fills = { flex: 1 };
    expect(ScrollView({ horizontal: true, style: fills }).props.style).toBe(fills);
    expect(FlatList({ horizontal: true, data: [], renderItem: row, style: [{ marginTop: 8 }, { flexGrow: 1 }] }).props.style).toEqual([{ marginTop: 8 }, { flexGrow: 1 }]);
  });

  it('fills when it turns whole pages, as a list down the page does', () => {
    expect(ScrollView({ horizontal: true, pagingEnabled: true }).props.style).toBeUndefined();
    expect(ScrollView({}).props.style).toBeUndefined();
  });
});
