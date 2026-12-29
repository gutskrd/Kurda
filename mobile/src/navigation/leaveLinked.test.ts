import { describe, expect, it, vi } from 'vitest';
import { leaveLinked } from './leaveLinked';

type Route = { name: string; path?: string };

const nav = (routes: Route[]) => ({
  canGoBack: () => routes.length > 1,
  goBack: vi.fn(),
  replace: vi.fn(),
  getState: () => ({ index: routes.length - 1, routes }),
});

const TABS: Route = { name: 'Tabs' };

describe('leaving a screen a link can open', () => {
  it('goes back to the screen that opened it', () => {
    const n = nav([TABS, { name: 'Riddles' }, { name: 'Riddle' }]);
    leaveLinked(n, 'Riddles');
    expect(n.goBack).toHaveBeenCalledTimes(1);
    expect(n.replace).not.toHaveBeenCalled();
  });

  it('goes to its collection, not Home, when a link laid the tabs under it', () => {
    const n = nav([TABS, { name: 'Riddle', path: '/riddles/hevir' }]);
    leaveLinked(n, 'Riddles');
    expect(n.replace).toHaveBeenCalledWith('Riddles');
    expect(n.goBack).not.toHaveBeenCalled();
  });

  it('goes back to the tab that opened it', () => {
    const n = nav([TABS, { name: 'HearIt' }]);
    leaveLinked(n, 'PracticeHub');
    expect(n.goBack).toHaveBeenCalledTimes(1);
  });

  it('goes to its collection when nothing at all is behind it', () => {
    const n = nav([{ name: 'Proverb' }]);
    leaveLinked(n, 'Proverbs');
    expect(n.replace).toHaveBeenCalledWith('Proverbs');
  });

  it('goes to its collection from an exercise a link opened', () => {
    const n = nav([TABS, { name: 'BuildSentence', path: '/practice/build' }]);
    leaveLinked(n, 'PracticeHub');
    expect(n.replace).toHaveBeenCalledWith('PracticeHub');
  });
});
