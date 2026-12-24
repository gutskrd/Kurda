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
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { AccountGateProvider } from '../auth/AccountGate';
import { usePostChooser } from './PostChooser';

patchReactNativeWeb({ reduceMotion: true });

const signedIn = testAuth.user;
const HOLD = { reason: 'possible_return' as const, since: '2026-11-19T10:00:00.000Z' };

/** A header's "+" and the chooser it opens, as the wall has them. */
function Plus(): React.JSX.Element {
  const { open, sheet } = usePostChooser();
  return (
    <>
      <button type="button" onClick={open}>
        +
      </button>
      {sheet}
    </>
  );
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
  resetHaptics();
  parent.off.clear();
});
afterEach(() => {
  cleanup();
  testAuth.user = signedIn;
});

describe('the ways into a new post', () => {
  it('opens out of the “+” into its ways in order, your day first, each with its picture and its name', async () => {
    tapPlus();
    const menu = await screen.findByTestId('post-chooser');
    expect(menu.getAttribute('aria-label')).toBe('New post');
    const ways = ['post-way-day', 'post-way-camera', 'post-way-photos', 'post-way-write'].map((id) => within(menu).getByTestId(id));
    expect(ways.map((way) => way.getAttribute('aria-label'))).toEqual(['My day', 'Take a photo', 'Choose photos', 'Write']);
    // Each way draws its own picture, hidden from a screen reader since the way already says what it is.
    const pictures = ways.map((way) => way.querySelector('svg[data-markup]')?.getAttribute('data-markup') ?? '');
    expect(new Set(pictures).size).toBe(4);
    for (const picture of pictures) expect(picture).toContain('aria-hidden="true"');
  });

  it.each([
    ['Take a photo', { start: 'camera' }],
    ['Choose photos', { pickPictures: true }],
    ['Write', { start: 'write' }],
  ] as const)('opens the composer ready for “%s” once the menu has gone, with a tick to open and a tap to choose', async (name, params) => {
    const felt: string[] = [];
    const stop = onHaptic((event) => felt.push(event));
    tapPlus();
    fireEvent.click(within(await screen.findByTestId('post-chooser')).getByRole('button', { name }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledTimes(1));
    stop();
    expect(navigation.navigate).toHaveBeenCalledWith('Compose', params);
    expect(screen.queryByTestId('post-chooser')).toBeNull();
    expect(felt).toEqual(['select', 'tap']);
  });

  it('opens the camera for your day', async () => {
    tapPlus();
    fireEvent.click(within(await screen.findByTestId('post-chooser')).getByRole('button', { name: 'My day' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('RojMake'));
  });

  it('closes from its ✕ or the dimmed page and opens nothing', async () => {
    tapPlus();
    fireEvent.click(await screen.findByTestId('post-chooser-close'));
    await waitFor(() => expect(screen.queryByTestId('post-chooser')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: '+' }));
    const menu = await screen.findByTestId('post-chooser');
    fireEvent.click(within(menu).getAllByRole('button', { name: 'Close' })[0]!);
    await waitFor(() => expect(screen.queryByTestId('post-chooser')).toBeNull());
    await new Promise((done) => setTimeout(done, 200));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('names its ways in the reader’s language, in the same order', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    try {
      tapPlus();
      const menu = await screen.findByTestId('post-chooser');
      expect(await within(menu).findByRole('button', { name: 'وێنەیەک بگرە' })).toBeTruthy();
      const order = within(menu)
        .getAllByRole('button')
        .map((b) => b.getAttribute('data-testid'))
        .filter((id) => id?.startsWith('post-way-'));
      expect(order).toEqual(['post-way-day', 'post-way-camera', 'post-way-photos', 'post-way-write']);
    } finally {
      localStorage.removeItem('kurda_locale_v1');
    }
  });
});

describe('who goes another way', () => {
  it('offers a guest an account instead, and opens nothing', async () => {
    testAuth.user = { ...signedIn, guest: true };
    tapPlus();
    expect(await screen.findByText('Create an account to post')).toBeTruthy();
    expect(screen.queryByTestId('post-way-camera')).toBeNull();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('takes a held account straight to the composer, which says why, rather than through ways that all end there', () => {
    testAuth.user = { ...signedIn, accountHold: HOLD };
    tapPlus();
    expect(screen.queryByTestId('post-chooser')).toBeNull();
    expect(navigation.navigate).toHaveBeenCalledWith('Compose');
  });

  it('does the same for a teen whose parent has turned posting off', () => {
    parent.off.add('posts');
    tapPlus();
    expect(screen.queryByTestId('post-chooser')).toBeNull();
    expect(navigation.navigate).toHaveBeenCalledWith('Compose');
  });
});
