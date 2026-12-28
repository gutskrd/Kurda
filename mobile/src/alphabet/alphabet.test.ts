import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
import { alphabetAudio } from './audio';
import { TILE_GAP, tileGrid } from './grid';
import { parseSeen } from './seen';

describe('the sounds on the phone', () => {
  it('plays nothing nobody has recorded', () => {
    expect(alphabetAudio({ clips: {} }).sounds.latinSound('c')).toBeNull();
    expect(alphabetAudio(null).sounds.latinWord('ç')).toBeNull();
  });

  it('plays a recording, and says who says it with the words it says', () => {
    const audio = alphabetAudio({
      clips: { 'kmr:sound:b': 'https://media.test/b.wav', 'kmr:word:b': 'https://media.test/bav.wav' },
      voices: { 'kmr:sound:b': { speaker: 'hevalo' } },
    });
    expect(audio.sounds.latinSound('b')).toBe('https://media.test/b.wav');
    expect(audio.voiceOf('https://media.test/b.wav')).toEqual({ voice: { speaker: 'hevalo' }, text: 'ba' });
    // A recording with no assigned speaker.
    expect(audio.voiceOf('https://media.test/bav.wav')).toBeNull();
    expect(audio.voiceOf(null)).toBeNull();
  });

  /** A newer server's speaker is not one this app can draw: the button stands alone. */
  it('shows nobody for a speaker this version does not know, or a recording it should not play', () => {
    const audio = alphabetAudio({
      clips: { 'kmr:sound:b': 'https://media.test/b.wav', 'kmr:sound:c': 'http://media.test/c.wav' },
      voices: { 'kmr:sound:b': { speaker: 'rojda' as never }, 'kmr:sound:c': { speaker: 'hamo' } },
    });
    expect(audio.voiceOf('https://media.test/b.wav')).toBeNull();
    expect(audio.sounds.latinSound('c')).toBeNull();
  });
});

describe('the letters opened on this phone', () => {
  it('reads back what was stored, and nothing from anything else', () => {
    expect(parseSeen(JSON.stringify({ kmr: ['c', 'ç'], ckb: ['be'] }))).toEqual({ kmr: ['c', 'ç'], ckb: ['be'] });
    expect(parseSeen(JSON.stringify({ kmr: ['c', 4, null] }))).toEqual({ kmr: ['c'], ckb: [] });
    expect(parseSeen('not json')).toEqual({ kmr: [], ckb: [] });
    expect(parseSeen(null)).toEqual({ kmr: [], ckb: [] });
  });
});

describe('the grid', () => {
  /** Each width less the 16-point gutters either side: a 375, a 430, and a tablet's 680 column. */
  it('fits four letters across the narrowest phone, five on a large one and eight in a tablet’s column', () => {
    expect(tileGrid(375 - 32).columns).toBe(4);
    expect(tileGrid(430 - 32).columns).toBe(5);
    expect(tileGrid(680 - 32).columns).toBe(8);
    for (const width of [343, 358, 398, 648]) {
      const { columns, tile } = tileGrid(width);
      expect(columns * tile + (columns - 1) * TILE_GAP).toBeLessThanOrEqual(width);
      // A fingertip's width and more.
      expect(tile).toBeGreaterThanOrEqual(44);
    }
  });
});
