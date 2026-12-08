// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-clipboard', () => import('../reports/testing/stubs'));
import { useState } from 'react';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { clipboardStub } from '../reports/testing/stubs';
import { CopyButton } from './CopyButton';
import { ClayButton } from './glass';
import { HoldButton } from './HoldButton';
import { SpringSwitch } from './Toggle';

patchReactNativeWeb({ reduceMotion: true });

afterEach(() => {
  cleanup();
  resetHaptics();
  vi.restoreAllMocks();
});

/** Every haptic felt from here until `stop` is called. */
function feel(): { felt: string[]; stop: () => void } {
  const felt: string[] = [];
  return { felt, stop: onHaptic((event) => felt.push(event)) };
}

describe('a button that must be held', () => {
  it('acts at once for a screen reader’s double tap, which cannot hold, with the firm tick it takes with', async () => {
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    const confirm = vi.fn();
    const { felt, stop } = feel();
    renderWithProviders(<HoldButton label="Hold to buy" onConfirm={confirm} />);
    await act(async () => undefined);
    const button = screen.getByRole('button', { name: 'Hold to buy' });
    fireEvent.click(button);
    stop();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(felt).toContain('correct');
  });

  it('answers a finger’s tap with how it works, and does not act', async () => {
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    const confirm = vi.fn();
    renderWithProviders(<HoldButton label="Hold to send" onConfirm={confirm} />);
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Hold to send' }));
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('takes nothing while its work is under way', async () => {
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    const confirm = vi.fn();
    renderWithProviders(<HoldButton label="Hold to send" onConfirm={confirm} busy />);
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Hold to send' }));
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('a button that says why it is gray', () => {
  it('says what it waits for on a press, and points there, without acting', async () => {
    const press = vi.fn();
    const why = vi.fn();
    renderWithProviders(<ClayButton label="Continue" disabled whyDisabled="Type the whole code first" onWhy={why} onPress={press} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Type the whole code first')).toBeTruthy();
    expect(why).toHaveBeenCalledTimes(1);
    expect(press).not.toHaveBeenCalled();
  });

  it('says nothing and takes nothing with no reason to give', () => {
    const press = vi.fn();
    renderWithProviders(<ClayButton label="Continue" disabled onPress={press} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(press).not.toHaveBeenCalled();
  });
});

describe('a button that copies', () => {
  it('says “Copied” in its own place with a light tap, then its words again', async () => {
    const { felt, stop } = feel();
    renderWithProviders(<CopyButton text="RJ7K-2Q4M" label="Copy code" />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    stop();
    expect(clipboardStub.text).toBe('RJ7K-2Q4M');
    expect(felt).toEqual(['tap']);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copy code' })).toBeTruthy(), { timeout: 3000 });
  });
});

describe('the drawn switch', () => {
  function Switch(): React.JSX.Element {
    const [on, setOn] = useState(false);
    return <SpringSwitch value={on} onValueChange={setOn} accessibilityLabel="Play sounds" />;
  }

  it('flips with a tick and says where it stands', () => {
    const { felt, stop } = feel();
    renderWithProviders(<Switch />);
    const control = screen.getByRole('switch', { name: 'Play sounds' });
    expect(control.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(control);
    stop();
    expect(screen.getByRole('switch', { name: 'Play sounds' }).getAttribute('aria-checked')).toBe('true');
    expect(felt).toEqual(['select']);
  });
});
