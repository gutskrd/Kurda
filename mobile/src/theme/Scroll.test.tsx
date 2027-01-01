// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));
import { cleanup, render, renderHook } from '@testing-library/react';
import type { FlatListProps } from 'react-native';
import { FlatList, ScrollView, SectionList } from './Scroll';

afterEach(cleanup);

const row = (): null => null;
/** What is handed on to the platform's own. */
const handed = (list: () => React.JSX.Element): Record<string, unknown> => renderHook(list).result.current.props as Record<string, unknown>;
const flat = (props: Partial<FlatListProps<unknown>>): Record<string, unknown> => handed(() => FlatList({ data: [], renderItem: row, ...props }));

describe('what scrolls', () => {
  it('hands the first tap to the button under it while the keyboard is up', () => {
    const all = [ScrollView({}).props, flat({}), handed(() => SectionList({ sections: [], renderItem: row }))];
    for (const list of all) expect(list).toMatchObject({ keyboardShouldPersistTaps: 'handled' });
  });

  it('leaves a page its own choice', () => {
    expect(ScrollView({ keyboardShouldPersistTaps: 'always' }).props).toMatchObject({ keyboardShouldPersistTaps: 'always' });
  });
});

describe('a row that scrolls sideways', () => {
  it('is as tall as what it holds, so what follows it stays on the screen', () => {
    const own = { marginTop: 8 };
    expect(ScrollView({ horizontal: true, style: own }).props.style).toEqual([{ flexGrow: 0 }, own]);
    expect(flat({ horizontal: true }).style).toEqual([{ flexGrow: 0 }, undefined]);
  });

  it('fills its place when its own style says so, as the reactions over a held message do', () => {
    const fills = { flex: 1 };
    expect(ScrollView({ horizontal: true, style: fills }).props.style).toBe(fills);
    expect(flat({ horizontal: true, style: [{ marginTop: 8 }, { flexGrow: 1 }] }).style).toEqual([{ marginTop: 8 }, { flexGrow: 1 }]);
  });

  it('fills when it turns whole pages, as a list down the page does', () => {
    expect(ScrollView({ horizontal: true, pagingEnabled: true }).props.style).toBeUndefined();
    expect(ScrollView({}).props.style).toBeUndefined();
  });
});

describe('a list’s rows', () => {
  const drawn: string[] = [];
  const draw = ({ item }: { item: string }): React.JSX.Element => {
    drawn.push(item);
    return <div>{item}</div>;
  };
  afterEach(() => void drawn.splice(0));

  it('stay as they are when the next page arrives', () => {
    const { rerender, container } = render(<FlatList data={['a', 'b']} renderItem={draw} keyExtractor={(k) => k} />);
    expect(drawn).toEqual(['a', 'b']);
    rerender(<FlatList data={['a', 'b', 'c']} renderItem={draw} keyExtractor={(k) => k} />);
    expect(drawn).toEqual(['a', 'b', 'c']);
    expect(container.textContent).toBe('abc');
  });

  it('are drawn again when what they also depend on changes, or the way they are drawn', () => {
    const list = (extra: number, way: typeof draw) => <FlatList data={['a', 'b']} renderItem={way} extraData={extra} keyExtractor={(k) => k} />;
    const { rerender, container } = render(list(1, draw));
    rerender(list(2, draw));
    expect(drawn).toEqual(['a', 'b', 'a', 'b']);
    rerender(list(2, ({ item }) => <b>{item.toUpperCase()}</b>));
    expect(container.textContent).toBe('AB');
  });

  it('stay as they are in a list of parts too', () => {
    const first = { title: 'one', data: ['a', 'b'] };
    const { rerender } = render(<SectionList sections={[first]} renderItem={draw} keyExtractor={(k) => k} />);
    rerender(<SectionList sections={[first, { title: 'two', data: ['c'] }]} renderItem={draw} keyExtractor={(k) => k} />);
    expect(drawn).toEqual(['a', 'b', 'c']);
  });
});
