// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
/** The parts of Hevalo a test says a parent has switched off. */
const parent = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('../parental/supervision', () => ({ useParentalOff: (part: string) => parent.off.has(part) }));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { AccountGateProvider } from '../auth/AccountGate';
import { overNew, useNewPost } from './newPost';

patchReactNativeWeb({ reduceMotion: true });

const signedIn = testAuth.user;

/** A header's "+", as Home has it. */
function Plus(): React.JSX.Element {
  const open = useNewPost();
  return <button onClick={open}>+</button>;
}
function tapPlus(): void {
  renderWithProviders(
    <AccountGateProvider>
      <Plus />
    </AccountGateProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: '+' }));
}

beforeEach(() => {
  navigation.navigate.mockReset();
  parent.off.clear();
});
afterEach(() => {
  cleanup();
  testAuth.user = signedIn;
});

describe('the “+”', () => {
  it('opens the page where everything new begins', () => {
    tapPlus();
    expect(navigation.navigate).toHaveBeenCalledWith('RojMake', { post: true });
  });

  it('offers a guest an account instead, and opens nothing', async () => {
    testAuth.user = { ...signedIn, guest: true };
    tapPlus();
    expect(await screen.findByText('Create an account to post')).toBeTruthy();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('takes a held account straight to the post’s own page, which says why', () => {
    testAuth.user = { ...signedIn, accountHold: { reason: 'possible_return', since: '2026-11-19T10:00:00.000Z' } };
    tapPlus();
    expect(navigation.navigate).toHaveBeenCalledWith('Compose');
  });

  it('does the same for a teen whose parent has turned posting off', () => {
    parent.off.add('posts');
    tapPlus();
    expect(navigation.navigate).toHaveBeenCalledWith('Compose');
  });
});

describe('a post over that page', () => {
  const stack = (focused: boolean) => ({ isFocused: () => focused, dispatch: vi.fn(), popTo: vi.fn() });

  it('closes both once it is done, only while it is in front', () => {
    const front = stack(true);
    overNew(front).onDone();
    expect(front.dispatch).toHaveBeenCalledWith({ type: 'POP', payload: { count: 2 } });
    const behind = stack(false);
    overNew(behind).onDone();
    expect(behind.dispatch).not.toHaveBeenCalled();
  });

  it('takes its words back there for the day', () => {
    const front = stack(true);
    overNew(front).onDay({ text: 'Roj baş!' });
    expect(front.popTo).toHaveBeenCalledWith('RojMake', { post: true, words: { text: 'Roj baş!' } });
  });
});
