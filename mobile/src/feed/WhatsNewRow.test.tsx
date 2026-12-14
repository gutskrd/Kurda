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
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { AccountGateProvider } from '../auth/AccountGate';
import { ROLL_MS, WhatsNewRow } from './WhatsNewRow';

const signedIn = testAuth.user;

/** The row as the wall has it, after Reduce Motion has been read. */
async function row({ reduceMotion = false } = {}): Promise<void> {
  patchReactNativeWeb({ reduceMotion });
  renderWithProviders(
    <AccountGateProvider>
      <WhatsNewRow />
    </AccountGateProvider>,
  );
  await act(async () => undefined);
}

const prompt = (): string | null => screen.getByTestId('whats-new-prompt').textContent;

beforeEach(() => {
  navigation.navigate.mockReset();
  parent.off.clear();
  testAuth.user = { ...signedIn, displayName: 'Rojda Azad' };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  testAuth.user = signedIn;
});

describe('the wall’s “What’s new?” row', () => {
  it('shows your face and name over the first idea, and opens the composer asking it', async () => {
    await row();
    const button = screen.getByRole('button', { name: 'Post something' });
    expect(button.textContent).toContain('Rojda Azad');
    expect(prompt()).toBe('What’s new?');
    // One button for a screen reader: the rolling words are hidden inside it.
    expect(screen.getByTestId('whats-new-prompt').closest('[aria-hidden="true"]')).toBeTruthy();
    fireEvent.click(button);
    expect(navigation.navigate).toHaveBeenCalledWith('Compose', { start: 'write', prompt: 'whatsNew.p1' });
  });

  it('rolls to the next idea every few seconds, and the composer asks the one showing', async () => {
    vi.useFakeTimers();
    await row();
    act(() => void vi.advanceTimersByTime(ROLL_MS));
    expect(prompt()).toBe('Learned a new word today?');
    act(() => void vi.advanceTimersByTime(ROLL_MS));
    expect(prompt()).toBe('Share a proverb you love');
    fireEvent.click(screen.getByRole('button', { name: 'Post something' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Compose', { start: 'write', prompt: 'whatsNew.p3' });
    // Round the six and back to the first.
    act(() => void vi.advanceTimersByTime(ROLL_MS * 4));
    expect(prompt()).toBe('What’s new?');
  });

  it('stays on the first idea under Reduce Motion', async () => {
    vi.useFakeTimers();
    await row({ reduceMotion: true });
    act(() => void vi.advanceTimersByTime(ROLL_MS * 3));
    expect(prompt()).toBe('What’s new?');
  });

  it.each([
    ['a guest', () => void (testAuth.user = { ...testAuth.user, guest: true })],
    ['a held account', () => void (testAuth.user = { ...testAuth.user, accountHold: { reason: 'possible_return', since: '2026-11-19T10:00:00.000Z' } })],
    ['an account a parent keeps from posting', () => void parent.off.add('posts')],
  ])('is not there for %s', async (_, as) => {
    as();
    await row();
    expect(screen.queryByTestId('whats-new')).toBeNull();
  });
});
