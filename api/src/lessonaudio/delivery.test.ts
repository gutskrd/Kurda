import { describe, expect, it } from 'vitest';
import { conversationLineKey, lessonAudioKey, type RecordingVoice } from '@kurda/shared';
import { lessonAudioFor, modelAudioAfterAnswer } from './delivery.js';

/**
 * A database holding recordings of `have`, spoken by `voices` where named, that counts its queries. As in the real
 * query, a recording with no speaker has no timeline.
 */
function fakeDb(have: Record<string, string>, voices: Record<string, RecordingVoice> = {}) {
  const calls: unknown[][] = [];
  return {
    calls,
    query: async (_sql: string, params: unknown[]) => {
      calls.push(params);
      // a batch asks for ANY($1::text[]), a single answer for one key
      const keys = typeof params[0] === 'string' ? [params[0]] : (params[0] as string[]);
      return {
        rows: keys
          .filter((k) => have[k])
          .map((k) => ({ key: k, url: have[k]!, speaker: voices[k]?.speaker ?? null, lipsync: voices[k]?.lipsync ?? null })),
      };
    },
  };
}

const TIMELINE = { v: 1 as const, d: 900, k: [[0, 0], [80, 5], [700, 0]] as Array<[number, number]> };

const URL = (n: string) => `https://cdn.test/lesson-audio/${n}.wav`;

describe('lessonAudioFor', () => {
  const lesson = [
    { type: 'translate' as const, payload: { prompt: 'Thank you', accepted: ['Spas', 'Spas dikim'] } },
    { type: 'listening' as const, payload: { accepted: ['Ez baş im.'], audioUrl: 'https://cdn.test/own.mp3' } },
    { type: 'match_pairs' as const, payload: { pairs: [{ left: 'Av', right: 'water' }, { left: 'Nan', right: 'bread' }] } },
    { type: 'multiple_choice' as const, payload: { prompt: '"Hello"?', options: ['Silav', 'Spas'], correctIndex: 0, say: 'Silav' } },
    { type: 'speaking' as const, payload: { prompt: 'Say it', reference: 'Roj baş' } },
    { type: 'writing' as const, payload: { prompt: 'Write it', accepted: ['bavê min'] } },
  ];

  it('looks every recording up in one query', async () => {
    const db = fakeDb({});
    await lessonAudioFor(db as never, lesson);
    expect(db.calls).toHaveLength(1);
    expect(new Set(db.calls[0]![0] as string[])).toEqual(new Set(['spas', 'ez baş im', 'av', 'nan', 'silav', 'roj baş', 'bavê min'].map(lessonAudioKey)));
  });

  it('tells whose line an item is while its recording waits for the answer: its speaker, else whoever it is planned for', async () => {
    const gap = { type: 'multiple_choice' as const, payload: { ask: 'missing', prompt: 'Ez Hamo ___.', options: ['me', 'im'], correctIndex: 0, say: 'Ez Hamo me.', voice: 'hevalo' } };
    const key = lessonAudioKey('Ez Hamo me.');
    // Recorded, and the speaker is known.
    expect(await lessonAudioFor(fakeDb({ [key]: URL('ez') }, { [key]: { speaker: 'hamo', lipsync: TIMELINE } }) as never, [gap])).toEqual([{ saidBy: 'hamo' }]);
    // Recorded by nobody named, and not recorded.
    expect(await lessonAudioFor(fakeDb({ [key]: URL('ez') }) as never, [gap])).toEqual([{ saidBy: 'hevalo' }]);
    expect(await lessonAudioFor(fakeDb({}) as never, [gap])).toEqual([{ saidBy: 'hevalo' }]);
    // Planned for nobody the apps can draw.
    expect(await lessonAudioFor(fakeDb({}) as never, [{ ...gap, payload: { ...gap.payload, voice: 'kawa' } }])).toEqual([{}]);
  });

  it('asks nothing when nothing could have a recording', async () => {
    const db = fakeDb({});
    const out = await lessonAudioFor(db as never, [
      { type: 'multiple_choice', payload: { prompt: 'x', options: ['a', 'b'], correctIndex: 0 } },
    ]);
    expect(out).toEqual([{}]);
    expect(db.calls).toHaveLength(0);
  });

  it('attaches the listening clip, the model to imitate and the cards, and nothing that is not recorded', async () => {
    const db = fakeDb({ spas: URL('spas'), 'ez baş im': URL('ezbasim'), av: URL('av'), silav: URL('silav'), 'roj baş': URL('roj') });
    const [translate, listening, pairs, mc, speaking, writing] = await lessonAudioFor(db as never, lesson);
    // the studio's recording comes before the clip the payload names
    expect(listening).toEqual({ audioUrl: URL('ezbasim'), modelAudioUrl: URL('ezbasim') });
    expect(speaking).toEqual({ modelAudioUrl: URL('roj') });
    // by the exact text on the card; the card without a recording is left out
    expect(pairs).toEqual({ audio: { Av: URL('av') } });
    // recorded, but each would say the answer: they come with the grading
    expect(translate).toEqual({});
    expect(mc).toEqual({});
    expect(writing).toEqual({});
  });

  describe('a model before the answer', () => {
    const have = { sê: URL('se'), silav: URL('silav'), agir: URL('agir'), îro: URL('iro'), av: URL('av'), spas: URL('spas') };
    const one = async (type: Parameters<typeof lessonAudioFor>[1][number]['type'], payload: unknown) =>
      (await lessonAudioFor(fakeDb(have) as never, [{ type, payload }]))[0];

    it('is sent when the prompt already shows its Kurdish and it is no option', async () => {
      expect(await one('multiple_choice', { prompt: '"Sê" çend e?', options: ['3', '2', '5'], correctIndex: 0, say: 'Sê' })).toEqual({
        modelAudioUrl: URL('se'),
      });
      // Kurdish to English: the Kurdish is the question
      expect(await one('translate', { prompt: 'Spas', accepted: ['Thank you'], say: 'Spas' })).toEqual({ modelAudioUrl: URL('spas') });
      expect(await one('writing', { prompt: 'Îro çi roj e? Write it in English', accepted: ['what day is today'], say: 'îro' })).toEqual({
        modelAudioUrl: URL('iro'),
      });
    });

    it('is held back when it is the answer', async () => {
      expect(await one('multiple_choice', { prompt: '"Hello" bi kurdî?', options: ['Silav', 'Spas'], correctIndex: 0, say: 'Silav' })).toEqual({});
      expect(await one('translate', { prompt: 'today', accepted: ['îro'] })).toEqual({});
      expect(await one('writing', { prompt: 'Write: water', accepted: ['av'] })).toEqual({});
      // shown in the prompt, and an option as well: still the answer
      expect(await one('multiple_choice', { prompt: 'Which is "Silav"?', options: ['Silav!', 'Spas'], correctIndex: 0, say: 'Silav' })).toEqual({});
      expect(await one('translate', { prompt: 'water (av)', accepted: ['av'] })).toEqual({});
    });

    it('is held back when the prompt does not show it, even if no option is word for word the same', async () => {
      expect(
        await one('multiple_choice', {
          prompt: 'What did Kawa light to announce freedom?',
          options: ['Agir (fire)', 'Av (water)', 'Berf (snow)'],
          correctIndex: 0,
          say: 'Agir',
        }),
      ).toEqual({});
    });

    it('counts only whole words as shown', async () => {
      // "av" inside "avahî" is not the word av
      expect(await one('translate', { prompt: 'Avahî', accepted: ['building'], say: 'av' })).toEqual({});
      expect(await one('translate', { prompt: 'Av û nan', accepted: ['water and bread'], say: 'av' })).toEqual({ modelAudioUrl: URL('av') });
    });
  });

  it('never lets a card name what a listening item in the same response plays', async () => {
    const db = fakeDb({ silav: URL('silav'), av: URL('av') });
    const [listening, pairs] = await lessonAudioFor(db as never, [
      { type: 'listening', payload: { accepted: ['Silav!'] } },
      { type: 'match_pairs', payload: { pairs: [{ left: 'Silav', right: 'hello' }, { left: 'Av', right: 'water' }] } },
    ]);
    expect(listening).toEqual({ audioUrl: URL('silav'), modelAudioUrl: URL('silav') });
    // the Silav card would put the transcription beside the clip's URL
    expect(pairs).toEqual({ audio: { Av: URL('av') } });
  });

  it('never lets a model shown beside its text name what a listening item in the same response plays', async () => {
    const db = fakeDb({ silav: URL('silav'), 'roj baş': URL('roj') });
    const [listening, quoted, speaking, otherSpeaking] = await lessonAudioFor(db as never, [
      { type: 'listening', payload: { accepted: ['Silav!'] } },
      { type: 'multiple_choice', payload: { prompt: '"Silav" çi ye?', options: ['hello', 'thanks'], correctIndex: 0, say: 'Silav' } },
      { type: 'speaking', payload: { prompt: 'Bêje: Silav', reference: 'Silav' } },
      { type: 'speaking', payload: { prompt: 'Bêje: Roj baş', reference: 'Roj baş' } },
    ]);
    // the listening item's own model is its clip, and names nothing
    expect(listening).toEqual({ audioUrl: URL('silav'), modelAudioUrl: URL('silav') });
    // each would put "Silav" beside the clip's URL: they come with the grading instead
    expect(quoted).toEqual({});
    expect(speaking).toEqual({});
    expect(otherSpeaking).toEqual({ modelAudioUrl: URL('roj') });
  });

  it('never sends a URL that a card in the same response pairs with an answer', async () => {
    // practice mixes lessons: the Silav card can sit beside the item whose right option is Silav
    const db = fakeDb({ silav: URL('silav'), îro: URL('iro') });
    const out = await lessonAudioFor(db as never, [
      { type: 'multiple_choice', payload: { prompt: 'Hello bi kurdî?', options: ['Silav', 'Spas'], correctIndex: 0, say: 'Silav' } },
      { type: 'translate', payload: { prompt: 'today', accepted: ['îro'] } },
      { type: 'match_pairs', payload: { pairs: [{ left: 'Silav', right: 'hello' }, { left: 'îro', right: 'today' }] } },
    ]);
    const cards = new Set(Object.values(out[2]!.audio ?? {}));
    expect(cards).toEqual(new Set([URL('silav'), URL('iro')]));
    for (const fields of out.slice(0, 2)) for (const url of Object.values(fields)) expect(cards.has(url as string)).toBe(false);
  });

  it('never keys the map by a text the learner is not shown', async () => {
    const db = fakeDb({ spas: URL('spas'), silav: URL('silav'), 'ez baş im': URL('ezbasim'), 'roj baş': URL('roj') });
    const out = await lessonAudioFor(db as never, lesson);
    for (const fields of out) {
      for (const text of Object.keys(fields.audio ?? {})) expect(['Av', 'Nan']).toContain(text);
    }
    expect(out[3]).not.toHaveProperty('audio');
  });

  it('keeps the payload’s spelling of each card, even when two spell one word differently', async () => {
    const db = fakeDb({ av: URL('av') });
    const [pairs] = await lessonAudioFor(db as never, [
      { type: 'match_pairs', payload: { pairs: [{ left: 'Av', right: 'water' }, { left: 'av!', right: 'water!' }] } },
    ]);
    expect(pairs).toEqual({ audio: { Av: URL('av'), 'av!': URL('av') } });
  });

  it('sends who says each recording beside it, and only beside it', async () => {
    const xezo: RecordingVoice = { speaker: 'xezo', lipsync: TIMELINE };
    const db = fakeDb(
      { 'ez baş im': URL('ezbasim'), av: URL('av'), nan: URL('nan'), 'roj baş': URL('roj'), silav: URL('silav') },
      { 'ez baş im': xezo, av: { speaker: 'hevalo' }, 'roj baş': { speaker: 'hamo', lipsync: TIMELINE }, silav: xezo },
    );
    const [translate, listening, pairs, mc, speaking] = await lessonAudioFor(db as never, lesson);
    expect(listening).toEqual({ audioUrl: URL('ezbasim'), audioVoice: xezo, modelAudioUrl: URL('ezbasim'), modelAudioVoice: xezo, saidBy: 'xezo' });
    expect(speaking).toEqual({ modelAudioUrl: URL('roj'), modelAudioVoice: { speaker: 'hamo', lipsync: TIMELINE }, saidBy: 'hamo' });
    // the Nan card has a recording and no character: its URL alone
    expect(pairs).toEqual({ audio: { Av: URL('av'), Nan: URL('nan') }, audioVoices: { Av: { speaker: 'hevalo' } } });
    // the right option's recording is held back, and its voice with it: only whose line it is goes along
    expect(translate).toEqual({});
    expect(mc).toEqual({ saidBy: 'xezo' });
  });

  it('holds a card’s voice back with its URL when a listening item plays the same recording', async () => {
    const db = fakeDb({ silav: URL('silav'), av: URL('av') }, { silav: { speaker: 'hamo' }, av: { speaker: 'xezo' } });
    const [, pairs] = await lessonAudioFor(db as never, [
      { type: 'listening', payload: { accepted: ['Silav!'] } },
      { type: 'match_pairs', payload: { pairs: [{ left: 'Silav', right: 'hello' }, { left: 'Av', right: 'water' }] } },
    ]);
    expect(pairs).toEqual({ audio: { Av: URL('av') }, audioVoices: { Av: { speaker: 'xezo' } } });
  });

  it('shrugs off malformed payloads', async () => {
    const db = fakeDb({});
    const out = await lessonAudioFor(db as never, [
      { type: 'match_pairs', payload: { pairs: [null, { left: 4 }] } },
      { type: 'listening', payload: null },
      { type: 'translate', payload: { accepted: 'Spas' } },
    ]);
    expect(out).toEqual([{}, {}, {}]);
  });
});

describe('lessonAudioFor, a conversation', () => {
  const talk = {
    type: 'conversation' as const,
    payload: {
      id: 'roadu01s2l3a',
      speakers: [{ name: 'Hamo', character: 'hamo' }, { learner: true }, { name: 'Xezo', character: 'xezo' }],
      lines: [
        { speaker: 0, text: 'Bi xêr hatî!' },
        { speaker: 1, text: 'Ser çavan!' },
        { speaker: 2, text: 'Ez jin im.' },
        { speaker: 0, text: 'Çay germ e!' },
      ],
    },
  };
  const hamo = (text: string) => conversationLineKey('roadu01s2l3a', 0, text);

  it('plays a line’s own take, else the take of its words when its part’s character said them', async () => {
    const db = fakeDb(
      { [hamo('Bi xêr hatî!')]: URL('own'), 'bi xêr hatî': URL('plain'), 'ser çavan': URL('ser'), 'ez jin im': URL('jin'), 'çay germ e': URL('germ') },
      { 'ez jin im': { speaker: 'xezo' }, 'çay germ e': { speaker: 'xezo' }, 'ser çavan': { speaker: 'hamo' } },
    );
    const [out] = await lessonAudioFor(db as never, [talk]);
    // the learner says their own line; Hamo does not say a line Xezo recorded
    expect(out!.lineAudio).toEqual([URL('own'), null, URL('jin'), null]);
    expect(out!.lineVoices?.[2]?.speaker).toBe('xezo');
  });

  it('holds a line’s take back when a listening item in the same response plays it', async () => {
    const db = fakeDb({ 'çay germ e': URL('germ'), 'ez jin im': URL('jin') }, { 'çay germ e': { speaker: 'hamo' }, 'ez jin im': { speaker: 'xezo' } });
    const [conversation] = await lessonAudioFor(db as never, [talk, { type: 'listening', payload: { accepted: ['Çay germ e!'] } }]);
    expect(conversation!.lineAudio).toEqual([null, null, URL('jin'), null]);
  });
});

describe('modelAudioAfterAnswer', () => {
  it('is the recording of the item’s primary text, whatever was sent before', async () => {
    const db = fakeDb({ silav: URL('silav'), îro: URL('iro') });
    expect(
      await modelAudioAfterAnswer(db as never, 'multiple_choice', { prompt: '"Hello"?', options: ['Silav', 'Na'], correctIndex: 0, say: 'Silav' }),
    ).toEqual({ modelAudioUrl: URL('silav') });
    expect(await modelAudioAfterAnswer(db as never, 'translate', { prompt: 'today', accepted: ['Îro.'] })).toEqual({
      modelAudioUrl: URL('iro'),
    });
  });

  it('is a Kurdish → English item’s Kurdish, never its English answer', async () => {
    const db = fakeDb({ 'ez ji amedê me': URL('amed'), 'i am from amed': URL('english') });
    const payload = { say: 'Ez ji Amedê me.', prompt: 'Translate into English', accepted: ['I am from Amed.'] };
    expect(await modelAudioAfterAnswer(db as never, 'translate', payload)).toEqual({ modelAudioUrl: URL('amed') });
    // and before the answer nothing is sent of it: the prompt does not show the Kurdish
    const before = fakeDb({ 'ez ji amedê me': URL('amed') });
    expect(await lessonAudioFor(before as never, [{ type: 'translate', payload }])).toEqual([{}]);
    expect(before.calls.flat(2)).not.toContain('i am from amed');
  });

  it('says who says it, when a character is chosen for it', async () => {
    const db = fakeDb({ îro: URL('iro'), spas: URL('spas') }, { îro: { speaker: 'xezo', lipsync: TIMELINE }, spas: { speaker: 'hamo' } });
    expect(await modelAudioAfterAnswer(db as never, 'translate', { prompt: 'today', accepted: ['Îro.'] })).toEqual({
      modelAudioUrl: URL('iro'),
      modelAudioVoice: { speaker: 'xezo', lipsync: TIMELINE },
    });
    // a speaker chosen and no timeline made yet
    expect(await modelAudioAfterAnswer(db as never, 'translate', { prompt: 'thanks', accepted: ['Spas'] })).toEqual({
      modelAudioUrl: URL('spas'),
      modelAudioVoice: { speaker: 'hamo' },
    });
  });

  it('is empty when there is nothing recorded, or nothing to record', async () => {
    const db = fakeDb({});
    expect(await modelAudioAfterAnswer(db as never, 'translate', { prompt: 'today', accepted: ['îro'] })).toEqual({});
    expect(await modelAudioAfterAnswer(db as never, 'match_pairs', { pairs: [{ left: 'av', right: 'water' }] })).toEqual({});
    expect(await modelAudioAfterAnswer(db as never, 'multiple_choice', { prompt: 'x', options: ['a', 'b'], correctIndex: 0 })).toEqual({});
    // nothing to look up: no query at all
    expect(db.calls).toHaveLength(1);
  });
});
