import { describe, expect, it } from 'vitest';
import { VOICE_BARS, canPost, cleanVoiceBars, emptyPostDraft, isEmptyDraft, parsePostDraft, readVoiceDraft, toCreatePostRequest, voiceBars } from './index.js';

const BARS = '0123456789'.repeat(4);

describe('the bars of a voice', () => {
  it('are drawn as loud as it was along the way, the loudest whole', () => {
    // Silence, then a voice near the phone, then one half as strong.
    const bars = voiceBars([...Array(100).fill(-160), ...Array(100).fill(-9), ...Array(200).fill(-27)]);
    expect(bars).toHaveLength(VOICE_BARS);
    expect(bars).toBe('0'.repeat(10) + '9'.repeat(10) + '3'.repeat(20));
  });

  it('are seen for somebody who speaks softly too, and for a take shorter than there are bars', () => {
    expect(Math.max(...[...voiceBars(Array(60).fill(-38))].map(Number))).toBe(9);
    expect(voiceBars([-10, -40, -10])).toMatch(/^9+0+9+$/);
  });

  it('are none for silence, and taken from outside only as they are drawn', () => {
    expect(voiceBars([])).toBe('0'.repeat(VOICE_BARS));
    expect(voiceBars(Array(80).fill(-160))).toBe('0'.repeat(VOICE_BARS));
    expect(cleanVoiceBars(BARS)).toBe(BARS);
    for (const no of [null, 12, '', '123', `${BARS}0`, 'x'.repeat(40)]) expect(cleanVoiceBars(no)).toBeNull();
  });
});

describe('a voice on a draft', () => {
  const draft = { ...emptyPostDraft(1), voice: { localUri: 'file:///a.m4a', mediaKey: null, ms: 4200, bars: BARS } };

  it('is a post without a word, sent once it has gone up', () => {
    expect(isEmptyDraft(draft)).toBe(false);
    expect(canPost({ ...draft, voiced: true }).ok).toBe(true);
    expect(canPost({ ...draft, voiced: false }).ok).toBe(false);
    expect(toCreatePostRequest(draft)).toBeNull();
    expect(toCreatePostRequest({ ...draft, voice: { ...draft.voice, mediaKey: 'voice-note/a' } })).toEqual({ type: 'gotin', body: '', audioMediaId: 'voice-note/a' });
  });

  it('comes back from the phone, or not at all with nothing left to send', () => {
    expect(parsePostDraft(JSON.stringify(draft))?.voice).toEqual(draft.voice);
    expect(parsePostDraft(emptyPostDraft(1))).not.toHaveProperty('voice');
    expect(readVoiceDraft({ localUri: 'a', ms: 'long', bars: 'loud' })).toEqual({ localUri: 'a', mediaKey: null, ms: 0, bars: '' });
    for (const no of [null, 'a', {}, { localUri: '', mediaKey: '' }]) expect(readVoiceDraft(no)).toBeNull();
  });
});
