import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommonActions, StackActions, StackRouter, type NavigationAction, type ParamListBase, type StackNavigationState } from '@react-navigation/routers';
import { sheetOnScreen, startLeaving } from '../theme/sheetLeaving';
import { carryOnWith } from './afterSheets';
import { rootRouter } from './returnTo';

type State = StackNavigationState<ParamListBase>;
const FRAME = 16;

/** The app's root stack, starting on the tabs. */
function stack() {
  const original = StackRouter({});
  const router = { ...original, ...(rootRouter(original as never) as Partial<typeof original>) };
  const options = { routeNames: ['Tabs', 'Lesson', 'Compose', 'UserProfile', 'Shop'], routeParamList: {}, routeGetIdList: {} };
  let state = router.getInitialState(options) as State;
  const go = (action: NavigationAction): void => {
    state = (router.getStateForAction(state, action as never, options) as State | null) ?? state;
  };
  carryOnWith(go);
  return { go, names: () => state.routes.map((r) => r.name) };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, FRAME));
  vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
});
afterEach(() => {
  carryOnWith(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a full page and a sheet on its way out', () => {
  it('opens at once with no sheet about', () => {
    const { go, names } = stack();
    go(CommonActions.navigate('Lesson', { lessonId: 'l1' }));
    expect(names()).toEqual(['Tabs', 'Lesson']);
  });

  it('waits until the sheet has gone, whether the sheet or the page spoke first', () => {
    const { go, names } = stack();
    const off = sheetOnScreen();
    go(CommonActions.navigate('Lesson', { lessonId: 'l1' }));
    const gone = startLeaving();
    vi.advanceTimersByTime(300);
    expect(names()).toEqual(['Tabs']);
    gone();
    off();
    expect(names()).toEqual(['Tabs', 'Lesson']);
  });

  it('waits for a page of its own window that is still leaving', () => {
    const { go, names } = stack();
    const gone = startLeaving();
    go(CommonActions.navigate('Compose'));
    vi.advanceTimersByTime(300);
    expect(names()).toEqual(['Tabs']);
    gone();
    expect(names()).toEqual(['Tabs', 'Compose']);
  });

  it('opens over a sheet that stays, a frame later', () => {
    const { go, names } = stack();
    const off = sheetOnScreen();
    go(CommonActions.navigate('Compose'));
    vi.advanceTimersByTime(FRAME);
    expect(names()).toEqual(['Tabs', 'Compose']);
    off();
  });

  it('keeps the steps in order: a page asked for behind a waiting one waits too', () => {
    const { go, names } = stack();
    go(CommonActions.navigate('Lesson', { lessonId: 'l1' }));
    const off = sheetOnScreen();
    const gone = startLeaving();
    go(StackActions.pop());
    go(CommonActions.navigate('Shop'));
    expect(names()).toEqual(['Tabs', 'Lesson']);
    vi.advanceTimersByTime(FRAME);
    gone();
    off();
    expect(names()).toEqual(['Tabs', 'Shop']);
  });

  it('sends a standing sheet away for a page that would open under it, not for one that opens over it', () => {
    const { go } = stack();
    const close = vi.fn();
    const off = sheetOnScreen(close);
    go(CommonActions.navigate('Compose'));
    vi.advanceTimersByTime(FRAME);
    expect(close).not.toHaveBeenCalled();
    go(StackActions.pop());
    vi.advanceTimersByTime(FRAME);
    go(CommonActions.navigate('UserProfile', { userId: 'u1' }));
    expect(close).toHaveBeenCalledTimes(1);
    off();
  });

  it('never holds a page that slides in, which the sheet does not stop', () => {
    const { go, names } = stack();
    const off = sheetOnScreen();
    const gone = startLeaving();
    go(CommonActions.navigate('UserProfile', { userId: 'u1' }));
    expect(names()).toEqual(['Tabs', 'UserProfile']);
    gone();
    off();
  });
});
