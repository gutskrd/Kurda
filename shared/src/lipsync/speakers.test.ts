import { describe, expect, it } from 'vitest';
import { initPlayer, reduce } from '../lesson-player.js';
import { SPEAKERS, isSpeakerId, suggestSpeaker, type RecordingVoice } from './speakers.js';

describe('speakers', () => {
  it('are the three characters, by the names the database checks', () => {
    expect(SPEAKERS).toEqual(['hevalo', 'hamo', 'xezo']);
    for (const speaker of SPEAKERS) expect(isSpeakerId(speaker)).toBe(true);
    for (const other of ['', 'Hamo', 'none', null, undefined, 1]) expect(isSpeakerId(other)).toBe(false);
  });

  it('who says the model reaches the feedback the player shows, and only when there is one', () => {
    const voice: RecordingVoice = { speaker: 'xezo', lipsync: { v: 1, d: 600, k: [[0, 0], [80, 5], [450, 0]] } };
    const session = { sessionId: 's', exercises: [{ id: 'a', type: 'speaking' as const }, { id: 'b', type: 'translate' as const }] };
    const said = reduce(initPlayer(session), {
      type: 'ANSWERED',
      result: { verdict: 'correct', accepted: true, modelAudioUrl: 'https://cdn.test/a.wav', modelAudioVoice: voice },
    });
    expect(said.feedback).toMatchObject({ modelAudioUrl: 'https://cdn.test/a.wav', modelAudioVoice: voice });
    const plain = reduce(initPlayer(session), {
      type: 'ANSWERED',
      result: { verdict: 'correct', accepted: true, modelAudioUrl: 'https://cdn.test/a.wav' },
    });
    expect(plain.feedback).not.toHaveProperty('modelAudioVoice');
  });
});

describe('the character a recording without one most likely is', () => {
  it('is the one the recorder’s account is linked to, whatever else they said', () => {
    expect(suggestSpeaker(['hamo'], { xezo: 9 })).toEqual({ speaker: 'hamo', why: 'linked' });
    expect(suggestSpeaker(['hamo', 'hamo'], {})).toEqual({ speaker: 'hamo', why: 'linked' });
  });

  it('else the one nearly all their other recordings are said as, from three on', () => {
    expect(suggestSpeaker([], { xezo: 3 })).toEqual({ speaker: 'xezo', why: 'usual', same: 3, of: 3 });
    expect(suggestSpeaker([], { xezo: 19, hamo: 1 })).toEqual({ speaker: 'xezo', why: 'usual', same: 19, of: 20 });
    expect(suggestSpeaker([], { xezo: 2 })).toBeNull();
    expect(suggestSpeaker([], { xezo: 8, hamo: 2 })).toBeNull();
    expect(suggestSpeaker([], {})).toBeNull();
  });

  it('where the account voices several characters, only their usual one when it is among them', () => {
    expect(suggestSpeaker(['hamo', 'xezo'], { xezo: 10 })).toEqual({ speaker: 'xezo', why: 'usual', same: 10, of: 10 });
    expect(suggestSpeaker(['hamo', 'xezo'], { hevalo: 10 })).toBeNull();
    expect(suggestSpeaker(['hamo', 'xezo'], { hamo: 5, xezo: 5 })).toBeNull();
  });
});
