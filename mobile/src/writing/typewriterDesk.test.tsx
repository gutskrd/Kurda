// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { DEFAULT_PAPER, PAPER_H, PAPER_W, TYPED_TEXT, paperLay, type LetterPaper } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { onHaptic, resetHaptics, type HapticEvent } from '../feedback/haptics';
import { loadSoundPref } from '../feedback/soundPref';
import { onKeySound, resetKeySounds } from '../feedback/typewriterSounds';
import { memoryStore } from '../keyboard/deviceStore';
import { LetterComposer } from '../letters/LetterComposer';
import { laidOut } from '../testing/layout';
import { machineReach, sightTop } from './Carriage';
import { BEND } from './SheetTop';

patchReactNativeWeb();

/* A walk over the letter desk: writing on it in the typewriter's face sounds and feels like the machine. */

let heard: string[] = [];
let felt: HapticEvent[] = [];
let stops: Array<() => void> = [];
beforeEach(async () => {
  await loadSoundPref(memoryStore());
  resetKeySounds(null);
  resetHaptics();
  heard = [];
  felt = [];
  stops = [onKeySound((h) => heard.push(h.file.replace(/^key-\d+$/, 'strike').replace(/^space-\d+$/, 'space'))), onHaptic((e) => felt.push(e))];
});
afterEach(() => {
  for (const stop of stops) stop();
  cleanup();
  resetKeySounds();
});

function desk(paper: LetterPaper): HTMLTextAreaElement {
  renderWithProviders(<LetterComposer label="Your letter" busy={false} onSend={() => undefined} canDraw paper={paper} testID="c" />);
  return screen.getByTestId('c-input') as HTMLTextAreaElement;
}

/** Each change a key apart, so none is taken for the one before it. */
async function keys(input: HTMLTextAreaElement, ...values: string[]): Promise<void> {
  for (const value of values) {
    await new Promise((resolve) => setTimeout(resolve, 35));
    fireEvent.change(input, { target: { value } });
  }
}

describe('the letter desk in the typewriter’s face', () => {
  it('strikes, thunks, ticks and rings as the writer types, and buzzes with every key but the return', async () => {
    const input = desk({ ...DEFAULT_PAPER, font: 'typewriter' });
    act(() => input.focus());
    await keys(input, 'S', 'Si', 'Si ', 'Si', 'Si\n');
    expect(heard).toEqual(['strike', 'strike', 'space', 'back', 'return']);
    expect(felt.filter((e) => e === 'strike')).toHaveLength(4);
  });

  it('stays silent and still in the app’s own face, until the typewriter is chosen', async () => {
    const input = desk(DEFAULT_PAPER);
    act(() => input.focus());
    await keys(input, 'S', 'Si');
    expect(heard).toEqual([]);
    expect(felt).toEqual([]);
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Font' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Typewriter' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Write' }));
    const back = screen.getByTestId('c-input') as HTMLTextAreaElement;
    act(() => back.focus());
    await keys(back, 'Sil');
    expect(heard).toEqual(['strike']);
  });

  it('strikes lightly along with a first line as it types itself out, and never buzzes for it', async () => {
    const input = desk({ ...DEFAULT_PAPER, font: 'typewriter' });
    fireEvent.click(screen.getByRole('button', { name: 'Need a first line?' }));
    fireEvent.click(screen.getByRole('button', { name: 'Silav! Tu çawa yî?, Hello! How are you?' }));
    const line = 'Silav! Tu çawa yî?';
    await waitFor(() => expect(input.value).toBe(line));
    expect(heard).toEqual([...line].map((letter) => (letter === ' ' ? 'space' : 'strike')));
    expect(felt.filter((e) => e === 'strike')).toEqual([]);
  });
});

describe('the sheet under the machine', () => {
  it('runs on under the whole carriage when the writing reaches the foot of a page', () => {
    const paper: LetterPaper = { ...DEFAULT_PAPER, font: 'typewriter', text: TYPED_TEXT.latin };
    desk(paper);
    const width = 402;
    const scale = width / PAPER_W;
    const { top, rule, foot, text } = paperLay(paper);
    const lines = Math.floor((PAPER_H - foot - top) / rule);
    laidOut(screen.getByTestId('c-sheet'), { width });
    laidOut(screen.getByTestId('c-twin'), { width, height: (top + lines * rule) * scale });
    const carriageFoot = (top + (lines - 1) * rule) * scale + machineReach({ step: rule * scale, size: text * scale }, width);
    expect(carriageFoot).toBeGreaterThan(PAPER_H * scale);
    expect(Number.parseFloat(screen.getByTestId('c-sheet').style.height)).toBeGreaterThan(carriageFoot);
  });

  it('keeps the line being written clear of the bend, with a poll to show under the sheet too', () => {
    const frame = { top: 40, step: 22 };
    expect(sightTop(0, frame, false)).toBe(0);
    expect(sightTop(3, frame, false)).toBe(40 + 2 * 22);
    for (const line of [0, 1, 4]) expect(40 + line * 22 - sightTop(line, frame, true)).toBeGreaterThanOrEqual(BEND);
    // Never from above the sheet.
    expect(sightTop(0, { top: 10, step: 22 }, true)).toBe(0);
  });
});
