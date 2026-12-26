// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { renderHook } from '@testing-library/react';
import { AppState } from 'react-native';
import type { WritingFont } from '@kurda/shared';
import { onHaptic, resetHaptics, type HapticEvent } from '../feedback/haptics';
import { loadSoundPref, setSounds } from '../feedback/soundPref';
import { onKeySound, resetKeySounds, type KeyFile } from '../feedback/typewriterSounds';
import { loadVibrationPref, setVibration } from '../feedback/vibrationPref';
import { memoryStore } from '../keyboard/deviceStore';
import { keystroke, useTypewriterFeel, type WritingHands } from './typewriterFeel';

/* Writing in the typewriter's face: which key each change is heard as, when it is felt, and when it stays quiet. */

describe('the key a change was made by', () => {
  it('reads a letter, a space, a deletion and a new line, wherever the caret stands', () => {
    expect(keystroke('Sila', 'Silav')).toBe('char');
    expect(keystroke('Slav', 'Silav')).toBe('char');
    expect(keystroke('Sil', 'Sill')).toBe('char');
    expect(keystroke('Silav', 'Silav ')).toBe('space');
    expect(keystroke('Silavheval', 'Silav heval')).toBe('space');
    expect(keystroke('Silav', 'Sila')).toBe('delete');
    expect(keystroke('Silav', 'Silav\n')).toBe('newline');
    expect(keystroke('Silav\nheval', 'Silav\n\nheval')).toBe('newline');
  });

  it('reads a letter in any script as one key', () => {
    expect(keystroke('Roj ba', 'Roj baş')).toBe('char');
    expect(keystroke('سڵا', 'سڵاو')).toBe('char');
    expect(keystroke('', 'ê')).toBe('char');
  });

  it('reads a paste, a word corrected or a letter typed over a selection as one paste', () => {
    expect(keystroke('', 'Silav heval')).toBe('paste');
    expect(keystroke('Silav ', 'Silav 👋🏽')).toBe('paste');
    expect(keystroke('teh', 'the ')).toBe('paste');
    expect(keystroke('Silav', 'Silaw')).toBe('paste');
  });

  it('reads a selection cut away as one deletion, and nothing changed as no key', () => {
    expect(keystroke('Silav heval', 'Silav')).toBe('delete');
    expect(keystroke('Silav', '')).toBe('delete');
    expect(keystroke('Silav', 'Silav')).toBeNull();
  });
});

describe('writing in the typewriter’s face', () => {
  let heard: { file: KeyFile; volume: number }[] = [];
  let felt: HapticEvent[] = [];
  let stops: Array<() => void> = [];
  let now = 10_000;

  beforeEach(async () => {
    await loadSoundPref(memoryStore());
    await loadVibrationPref(memoryStore());
    vi.useFakeTimers();
    now = 10_000;
    vi.setSystemTime(now);
    resetKeySounds(null);
    resetHaptics();
    heard = [];
    felt = [];
    stops = [onKeySound((h) => heard.push(h)), onHaptic((e) => felt.push(e))];
  });
  afterEach(async () => {
    for (const stop of stops) stop();
    await setSounds(true, memoryStore());
    await setVibration(true, memoryStore());
    resetKeySounds();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** A desk's words as they change, a tenth of a second apart (or `gap` ms) as a writer types. */
  function desk(text: string, font: WritingFont = 'typewriter', hands: WritingHands = { keys: true, typingOut: false }) {
    let props = { text, font, hands };
    const view = renderHook((p: typeof props) => useTypewriterFeel(p.text, p.font, p.hands), { initialProps: props });
    return (next: Partial<typeof props>, gap = 100): void => {
      now += gap;
      vi.setSystemTime(now);
      props = { ...props, ...next };
      view.rerender(props);
    };
  }
  const kinds = (): string[] => heard.map((h) => h.file.replace(/^key-\d+$/, 'strike').replace(/^space-\d+$/, 'space'));

  it('strikes each letter, thunks a space, ticks a deletion, rings a new line and strikes a paste once', () => {
    const type = desk('');
    for (const text of ['S', 'Si', 'Si ', 'Si', 'Si\n', 'Si\nSilav heval']) type({ text });
    expect(kinds()).toEqual(['strike', 'strike', 'space', 'back', 'return', 'strike']);
    // every key but the new line is felt; the carriage knocks for that one as it returns
    expect(felt).toEqual(['strike', 'strike', 'strike', 'strike', 'strike']);
  });

  it('never strikes the same key twice in a row, and never at quite the same loudness', () => {
    const type = desk('');
    let text = '';
    for (const letter of 'Rojbaşhevalê') type({ text: (text += letter) });
    expect(heard).toHaveLength(12);
    heard.slice(1).forEach((h, i) => expect(h.file).not.toBe(heard[i]!.file));
    for (const h of heard) expect(h.volume).toBeGreaterThanOrEqual(0.8);
    expect(new Set(heard.map((h) => h.volume)).size).toBeGreaterThan(1);
  });

  it('is silent and still in every other face, and starts with the typewriter', () => {
    for (const font of ['clean', 'hand', 'book'] as const) {
      const type = desk('Silav', font);
      type({ text: 'Silav ' });
      type({ text: 'Silav\n' });
    }
    expect(heard).toEqual([]);
    expect(felt).toEqual([]);
    const type = desk('Silav', 'clean');
    type({ font: 'typewriter' });
    expect(heard).toEqual([]);
    type({ text: 'Silav!' });
    expect(kinds()).toEqual(['strike']);
  });

  it('hears only the writer’s keys: not the words it opens with, nor a draft arriving while the keyboard is down', () => {
    const type = desk('Silav heval', 'typewriter', { keys: false, typingOut: false });
    type({ text: 'Silav heval, tu çawa yî?' });
    expect(heard).toEqual([]);
    type({ hands: { keys: true, typingOut: false } });
    expect(heard).toEqual([]);
    type({ text: 'Silav heval, tu çawa yî?!' });
    expect(kinds()).toEqual(['strike']);
  });

  it('strikes lightly along with a first line typing itself out, to its last letter, and never buzzes for it', () => {
    const type = desk('', 'typewriter', { keys: false, typingOut: false });
    type({ hands: { keys: false, typingOut: true } });
    type({ text: 'R' });
    type({ text: 'Ro' });
    type({ text: 'Roj' });
    // the last letter lands in the same moment the line stops typing
    type({ text: 'Roj ', hands: { keys: false, typingOut: false } });
    expect(kinds()).toEqual(['strike', 'strike', 'strike', 'space']);
    for (const h of heard) expect(h.volume).toBeLessThanOrEqual(0.5);
    expect(felt).toEqual([]);
    // then the keyboard comes up, and the writer's own keys are heard and felt in full
    type({ hands: { keys: true, typingOut: false } });
    type({ text: 'Roj b' });
    expect(heard.at(-1)!.volume).toBeGreaterThanOrEqual(0.8);
    expect(felt).toEqual(['strike']);
  });

  it('keeps to Settings → Sounds and Settings → Vibration, each on its own', async () => {
    const type = desk('');
    await setSounds(false, memoryStore());
    type({ text: 'S' });
    expect(heard).toEqual([]);
    expect(felt).toEqual(['strike']);
    await setSounds(true, memoryStore());
    await setVibration(false, memoryStore());
    type({ text: 'Si' });
    expect(kinds()).toEqual(['strike']);
    expect(felt).toEqual(['strike']);
  });

  it('is silent and still while the app is in the background', () => {
    const type = desk('');
    vi.spyOn(AppState, 'currentState', 'get').mockReturnValue('background');
    type({ text: 'S' });
    expect(heard).toEqual([]);
    expect(felt).toEqual([]);
  });

  it('keeps up with fast typing, but hears and feels a change within a key’s own moment once', () => {
    const type = desk('');
    let text = '';
    for (const letter of 'Silav') type({ text: (text += letter) }, 40);
    expect(kinds()).toEqual(['strike', 'strike', 'strike', 'strike', 'strike']);
    expect(felt).toHaveLength(5);
    type({ text: 'Silav!' }, 20);
    expect(heard).toHaveLength(5);
    expect(felt).toHaveLength(5);
  });
});
