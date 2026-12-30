// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { useLayoutEffect } from 'react';
import { Platform, Alert as SystemAlert } from 'react-native';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useI18n } from '../i18n/I18nContext';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { Alert, answersOf } from './Alert';
import { QuestionHost } from './QuestionHost';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** "Delete page 2?" with its two answers, and what was answered. */
function askToDelete(title = 'Delete page 2?') {
  const said: string[] = [];
  act(() =>
    Alert.alert(title, 'Everything on it will be gone.', [
      { text: 'Cancel', style: 'cancel', onPress: () => said.push('kept') },
      { text: 'Delete', style: 'destructive', onPress: () => said.push('deleted') },
    ]),
  );
  return said;
}

/** The app read in Kurmancî. */
function InKurmanci(): null {
  const { setLocale } = useI18n();
  useLayoutEffect(() => setLocale('ku'), [setLocale]);
  return null;
}

const answersShown = (): string[] =>
  [...screen.getByTestId('question').querySelectorAll('[role="button"]')].map((b) => b.getAttribute('aria-label')!).filter((l) => ['Cancel', 'Delete'].includes(l));

describe('the app’s own question', () => {
  it('says what it asks, and answers once the sheet has gone', () => {
    vi.useFakeTimers();
    renderWithProviders(<QuestionHost />);
    const said = askToDelete();
    expect(screen.getByRole('heading').textContent).toBe('Delete page 2?');
    expect(screen.getByText('Everything on it will be gone.')).toBeTruthy();
    expect(answersShown()).toEqual(['Cancel', 'Delete']);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    // A second tap falls on a sheet that is leaving.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(said).toEqual([]);
    act(() => vi.advanceTimersByTime(400));
    expect(said).toEqual(['deleted']);
    expect(screen.queryByTestId('question')).toBeNull();
  });

  it('answers with the way back when it is put away without one', () => {
    vi.useFakeTimers();
    renderWithProviders(<QuestionHost />);
    const said = askToDelete();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    act(() => vi.advanceTimersByTime(400));
    expect(said).toEqual(['kept']);
  });

  it('closes a word with nothing to choose in the reader’s own language', () => {
    renderWithProviders(
      <>
        <InKurmanci />
        <QuestionHost />
      </>,
    );
    act(() => Alert.alert('Hesabê te hat jêbirin'));
    expect(screen.getAllByText('Bigire')).toHaveLength(1);
  });

  it('keeps a second question for after the first', () => {
    vi.useFakeTimers();
    renderWithProviders(<QuestionHost />);
    askToDelete();
    askToDelete('Delete page 3?');
    expect(screen.getByRole('heading').textContent).toBe('Delete page 2?');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    act(() => vi.advanceTimersByTime(400));
    expect(screen.getByRole('heading').textContent).toBe('Delete page 3?');
  });

  it('leaves the asking to an iPhone’s own box', () => {
    const system = vi.spyOn(SystemAlert, 'alert').mockImplementation(() => undefined);
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    renderWithProviders(<QuestionHost />);
    askToDelete();
    expect(system).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('question')).toBeNull();
  });
});

describe('the answers from the top down', () => {
  const look = (...buttons: Parameters<typeof answersOf>[0]) => answersOf(buttons).map((a) => `${a.button?.text} ${a.tone} ${a.variant}`);
  const cancel = { text: 'Cancel', style: 'cancel' as const };

  it('puts what the question is about first and filled, the way back last', () => {
    expect(look(cancel, { text: 'Allow' })).toEqual(['Allow primary solid', 'Cancel neutral outline']);
    expect(look({ text: 'Read more' }, cancel, { text: 'Allow' })).toEqual(['Allow primary solid', 'Read more neutral outline', 'Cancel neutral outline']);
  });

  it('fills the way back where the other cannot be undone, which is red', () => {
    expect(look(cancel, { text: 'Delete', style: 'destructive' })).toEqual(['Cancel neutral solid', 'Delete danger outline']);
  });

  it('has one answer to a word with nothing to choose', () => {
    expect(look({ text: 'Got it' })).toEqual(['Got it primary solid']);
    expect(answersOf([])).toEqual([{ tone: 'primary', variant: 'solid' }]);
  });
});
