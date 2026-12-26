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
