// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { ICON_PATHS } from '../theme/icon-paths';
import { DARK, LIGHT } from '../theme/palette';
import { TRANSLATIONS } from '../i18n/translations';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { onSound, resetSounds } from '../feedback/sounds';
import { Verdict } from './Verdict';

vi.mock('react-native', () => import('./testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));

patchReactNativeWeb();
afterEach(cleanup);

describe('a game’s verdict', () => {
  it('draws the app’s own trophy over a win, in the gold made for the page', () => {
    const { container } = renderWithProviders(<Verdict won live={false}>{TRANSLATIONS.en['games.youWon']}</Verdict>);
    expect(screen.getByRole('heading', { name: 'You won!' })).toBeTruthy();
    const trophy = container.querySelector('svg path');
    expect(trophy?.getAttribute('d')).toBe(ICON_PATHS.trophy[0]);
    // Whichever scheme the test device is in: its gold for text, never white or the label colour.
    expect([LIGHT.goldText, DARK.goldText]).toContain(trophy?.getAttribute('fill'));
  });

  it('draws nothing over a game that was not won', () => {
    const { container } = renderWithProviders(<Verdict won={false} live={false}>Game over</Verdict>);
    expect(screen.getByRole('heading', { name: 'Game over' })).toBeTruthy();
    expect(container.querySelector('svg')).toBeNull();
  });

  it('is heard and felt once when the game ends here, and never when an old result is opened', () => {
    const heard: string[] = [];
    const felt: string[] = [];
    const quiet = [onSound((file) => heard.push(file)), onHaptic((event) => felt.push(event))];
    const ends = [
      [<Verdict won live={false}>You won!</Verdict>, [], []],
      [<Verdict won live>You won!</Verdict>, ['reward'], ['celebrate']],
      [<Verdict won={false} live>Game over</Verdict>, ['round'], []],
      [<Verdict won={false} live best>Game over</Verdict>, ['reward'], ['celebrate']],
    ] as const;
    for (const [end, sounds, haptics] of ends) {
      resetSounds();
      resetHaptics();
      heard.length = felt.length = 0;
      renderWithProviders(end);
      expect([heard, felt]).toEqual([sounds, haptics]);
      cleanup();
    }
    quiet.forEach((stop) => stop());
  });

  // An emoji in the text would be read out before the words, in every language.
  it('keeps the words free of the emoji the icons replaced', () => {
    for (const [locale, catalogue] of Object.entries(TRANSLATIONS)) {
      for (const key of ['games.youWon', 'games.wordle.solved', 'play.chat.preview', 'comments.voice', 'chat.preview.gift'] as const) {
        expect(catalogue[key], `${locale} ${key}`).not.toMatch(/\p{Extended_Pictographic}/u);
      }
    }
  });
});
