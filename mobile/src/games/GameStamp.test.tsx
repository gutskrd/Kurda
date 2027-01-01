// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, screen, waitFor } from '@testing-library/react';
import { GAME_EMBLEMS, gameEmblemHue, stampLook } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { stampSize } from '@kurda/shared';
import { DarkScheme } from '../theme/ThemeProvider';
import { GameStamp } from './GameStamp';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

describe('a stamp’s sizes', () => {
  it('gives every stamp of one width the same height, whatever is written on it', () => {
    const a = stampSize(170);
    expect(a.art).toBe(170 - a.pad * 2);
    expect(a.height).toBeGreaterThan(a.art + a.pad);
    expect(stampSize(170)).toEqual(a);
  });

  it('gives the stamp put forward more room for its larger words', () => {
    expect(stampSize(228, true).height - stampSize(228).height).toBeGreaterThan(0);
  });

  it('grows with the reader’s text size, and never shrinks under the usual one', () => {
    expect(stampSize(170, false, 1.3).height).toBeGreaterThan(stampSize(170).height);
    expect(stampSize(170, false, 0.8).height).toBe(stampSize(170).height);
    // The cover keeps its size: it is the words that need the room.
    expect(stampSize(170, false, 1.3).art).toBe(stampSize(170).art);
  });

  it('keeps a margin inside the perforations however narrow the stamp', () => {
    expect(stampSize(100).pad).toBe(14);
    expect(stampSize(60).art).toBeGreaterThanOrEqual(0);
  });
});

describe('a game’s stamp', () => {
  it('shows the game’s name and what it means under it', () => {
    renderWithProviders(<GameStamp game="race" name="Pêşbaziya Nivîsandinê" meaning="Typing race" width={170} />);
    expect(screen.getByText('Pêşbaziya Nivîsandinê')).toBeTruthy();
    expect(screen.getByText('Typing race')).toBeTruthy();
    // A picture, not a control: whoever shows it is the thing that is pressed.
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('leaves out the meaning where the name says it already', () => {
    renderWithProviders(<GameStamp game="peyvok" name="Peyvok" width={170} />);
    expect(screen.getAllByText('Peyvok')).toHaveLength(1);
  });

  it('draws for every game, by day and large', () => {
    for (const game of GAME_EMBLEMS) {
      renderWithProviders(<GameStamp game={game} name={game} width={228} large />);
      expect(screen.getByText(game)).toBeTruthy();
      cleanup();
    }
  });
});

/** A colour as a browser reports it back. */
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;

/** The stamp's light and its paper: each a picture, how large it is drawn and in which colour. */
const paperOf = (): { light: Printed; paper: Printed } => {
  const [light, paper] = [...screen.getByTestId('stamp-paper').children].map((el) => ({
    width: parseFloat((el as HTMLElement).style.width),
    left: parseFloat((el as HTMLElement).style.left),
    opacity: (el as HTMLElement).style.opacity,
    color: el.querySelector('feFlood')?.getAttribute('flood-color') ?? null,
    picture: /([\w-]+)\.webp/.exec(el.innerHTML)?.[1],
  }));
  return { light: light!, paper: paper! };
};
interface Printed {
  width: number;
  left: number;
  opacity: string;
  color: string | null;
  picture: string | undefined;
}

describe('a stamp by day and by night', () => {
  it('is printed by day in the hue’s palest step and deep shade, with its long light', async () => {
    const day = stampLook('light', gameEmblemHue('detective'), true);
    // The app read by day: the reader's own choice, kept where the app keeps it.
    localStorage.setItem('kurda_theme_pref_v1', 'light');
    try {
      renderWithProviders(<GameStamp game="detective" name="Detektîf" meaning="Detective" width={228} large />);
      await waitFor(() => expect(paperOf().paper.color).toBe(day.paper));
      expect(paperOf()).toEqual({
        light: { width: 228 + day.reach * 2, left: -day.reach, opacity: '1', color: day.glow, picture: 'stamp-light' },
        paper: { width: 228, left: 0, opacity: '', color: day.paper, picture: 'stamp-paper' },
      });
      expect(getComputedStyle(screen.getByText('Detektîf')).color).toBe(rgb(day.ink));
      expect(getComputedStyle(screen.getByText('Detective')).color).toBe(rgb(day.inkSoft));
    } finally {
      localStorage.removeItem('kurda_theme_pref_v1');
    }
  });

  // Paper on a dark table stays light; a dark fill would lose the perforations.
  it('stays light paper by night, in the day’s deep ink, with a short halo', () => {
    const night = stampLook('dark', gameEmblemHue('rhyme'), true);
    renderWithProviders(
      <DarkScheme>
        <GameStamp game="rhyme" name="Peyvên Hevserwa" meaning="Rhyming words" width={170} large />
      </DarkScheme>,
    );
    expect(paperOf()).toEqual({
      light: { width: 170 + night.reach * 2, left: -night.reach, opacity: '1', color: night.glow, picture: 'stamp-halo' },
      paper: { width: 170, left: 0, opacity: '', color: night.paper, picture: 'stamp-paper' },
    });
    expect(getComputedStyle(screen.getByText('Peyvên Hevserwa')).color).toBe(rgb(night.ink));
    expect(getComputedStyle(screen.getByText('Rhyming words')).color).toBe(rgb(night.inkSoft));
  });
});
