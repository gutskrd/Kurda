import { describe, expect, it } from 'vitest';
import {
  InvalidExercisePayloadError,
  checkAnswer,
  optionOrder,
  revealExercise,
  sanitizeExercise,
  setShuffleKey,
  validateExercisePayload,
} from './exercises.js';
import type { ExerciseType } from './repository.js';
import { createHash } from 'node:crypto';
import { DEV_JWT_SECRET } from '../config/env.js';

/** A delivery seed, `${sessionId}:${exerciseId}` in production. */
const SEED = 'session-1:exercise-1';
const grade = (type: ExerciseType, payload: unknown, answer: unknown, seed = SEED) =>
  checkAnswer(type, payload, answer, seed);

describe('validateExercisePayload', () => {
  it('accepts valid payloads for each type', () => {
    expect(() =>
      validateExercisePayload('multiple_choice', {
        prompt: '"Sêv" bi îngilîzî?',
        options: ['Apple', 'Bread', 'Water'],
        correctIndex: 0,
      }),
    ).not.toThrow();
    expect(() =>
      validateExercisePayload('translate', { prompt: 'Ez baş im', accepted: ['I am fine'] }),
    ).not.toThrow();
    expect(() =>
      validateExercisePayload('match_pairs', {
        pairs: [
          { left: 'sêv', right: 'apple' },
          { left: 'av', right: 'water' },
        ],
      }),
    ).not.toThrow();
  });

  it('rejects a correctIndex out of range', () => {
    expect(() =>
      validateExercisePayload('multiple_choice', {
        prompt: 'x',
        options: ['a', 'b'],
        correctIndex: 5,
      }),
    ).toThrow(InvalidExercisePayloadError);
  });

  it('rejects too-few options / empty accepted / single pair', () => {
    expect(() =>
      validateExercisePayload('multiple_choice', { prompt: 'x', options: ['a'], correctIndex: 0 }),
    ).toThrow(InvalidExercisePayloadError);
    expect(() => validateExercisePayload('translate', { prompt: 'x', accepted: [] })).toThrow();
    expect(() =>
      validateExercisePayload('match_pairs', { pairs: [{ left: 'a', right: 'b' }] }),
    ).toThrow();
  });

  it('exposes per-field issues', () => {
    try {
      validateExercisePayload('multiple_choice', { prompt: '', options: [], correctIndex: 0 });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidExercisePayloadError);
      expect((err as InvalidExercisePayloadError).issues.length).toBeGreaterThan(0);
    }
  });
});

describe('checkAnswer — multiple_choice', () => {
  const payload = { prompt: 'x', options: ['Apple', 'Bread', 'Water'], correctIndex: 0 };
  /** Where an option is shown for a seed — what a learner taps. */
  const shownAt = (option: string, seed = SEED) =>
    (sanitizeExercise('multiple_choice', payload, seed).options as string[]).indexOf(option);

  it('grades the right and wrong choice server-side, by the position the learner saw', () => {
    expect(grade('multiple_choice', payload, { choice: shownAt('Apple') })).toEqual({
      verdict: 'correct',
      accepted: true,
      correction: undefined,
    });
    const wrong = grade('multiple_choice', payload, { choice: shownAt('Water') });
    expect(wrong.accepted).toBe(false);
    expect(wrong.correction).toBe('Apple');
  });

  it('treats a malformed answer as wrong, never a crash', () => {
    expect(grade('multiple_choice', payload, { nope: true }).accepted).toBe(false);
    expect(grade('multiple_choice', payload, null).accepted).toBe(false);
    expect(grade('multiple_choice', payload, { choice: 9 }).accepted).toBe(false); // past the last option
  });
});

describe('multiple-choice shuffle', () => {
  const payload = { prompt: '"Sêv" bi îngilîzî?', options: ['Apple', 'Bread', 'Water', 'Milk'], correctIndex: 0 };
  const seeds = Array.from({ length: 40 }, (_, i) => `session-${i}:exercise-${i % 7}`);
  const shown = (seed: string) => sanitizeExercise('multiple_choice', payload, seed).options as string[];

  it('shows every option exactly once', () => {
    for (const seed of seeds) expect([...shown(seed)].sort()).toEqual([...payload.options].sort());
  });

  it('is stable for one seed, so a resumed session shows the same order', () => {
    for (const seed of seeds) expect(shown(seed)).toEqual(shown(seed));
    expect(optionOrder(4, SEED)).toEqual(optionOrder(4, SEED));
  });

  it('cannot be recomputed from the ids the client is sent', () => {
    // what the order used to be: sha1 of the seed and position, both public
    const unkeyed = (seed: string) =>
      [0, 1, 2, 3]
        .map((i) => ({ i, k: createHash('sha1').update(`${seed}:${i}`).digest('hex') }))
        .sort((a, b) => (a.k < b.k ? -1 : 1))
        .map((x) => x.i);
    const matches = seeds.filter((seed) => optionOrder(4, seed).join() === unkeyed(seed).join()).length;
    expect(matches).toBeLessThan(seeds.length / 2);
    // and it follows the server's key: another key, another order
    const before = seeds.map((seed) => optionOrder(4, seed).join());
    setShuffleKey('another-server-secret-that-is-long-enough');
    try {
      const after = seeds.map((seed) => optionOrder(4, seed).join());
      expect(after).not.toEqual(before);
    } finally {
      setShuffleKey(DEV_JWT_SECRET);
    }
  });

  it('differs across seeds, and does not leave the answer first', () => {
    const orders = new Set(seeds.map((seed) => shown(seed).join('|')));
    expect(orders.size).toBeGreaterThan(5);
    const answerFirst = seeds.filter((seed) => shown(seed)[0] === 'Apple').length;
    expect(answerFirst).toBeLessThan(seeds.length / 2);
  });

  it('maps every displayed position back to the option shown there', () => {
    for (const seed of seeds) {
      shown(seed).forEach((option, choice) => {
        const result = grade('multiple_choice', payload, { choice }, seed);
        expect(result.accepted, `${seed}: ${option} at ${choice}`).toBe(option === 'Apple');
      });
    }
  });

  /**
   * Every seeded item had its answer first; with the shuffle, always tapping the top option scores about one in four.
   */
  it('no longer gives full marks to a learner who always taps the first option', () => {
    const right = seeds.filter((seed) => grade('multiple_choice', payload, { choice: 0 }, seed).accepted).length;
    expect(right).toBeLessThan(seeds.length);
    expect(right / seeds.length).toBeLessThan(0.5);
  });
});

describe('checkAnswer — translate (diacritic tolerance)', () => {
  const payload = { prompt: 'apple', accepted: ['sêv', 'sêvek'] };

  it('accepts an exact match', () => {
    expect(grade('translate', payload, { text: 'sêv' })).toEqual({
      verdict: 'correct',
      accepted: true,
    });
  });

  it('accepts case/whitespace variants', () => {
    expect(grade('translate', payload, { text: '  SÊV  ' }).verdict).toBe('correct');
  });

  it('accepts any of the listed answers', () => {
    expect(grade('translate', payload, { text: 'sêvek' }).accepted).toBe(true);
  });

  it('flags a diacritic slip as an accepted typo, not wrong', () => {
    const res = grade('translate', payload, { text: 'sev' }); // missing ê
    expect(res.verdict).toBe('typo');
    expect(res.accepted).toBe(true);
    expect(res.correction).toBe('sêv');
  });

  it('marks a genuinely wrong answer wrong with the canonical correction', () => {
    const res = grade('translate', payload, { text: 'banana' });
    expect(res.verdict).toBe('wrong');
    expect(res.accepted).toBe(false);
    expect(res.correction).toBe('sêv');
  });

  it('empty answer is wrong (not a phantom typo match)', () => {
    expect(grade('translate', payload, { text: '' }).accepted).toBe(false);
  });

  it('ignores punctuation, as an answer built from word tiles has none', () => {
    const sentence = { prompt: 'I am fine, thanks.', accepted: ['Ez baş im, spas.'] };
    expect(grade('translate', sentence, { text: 'Ez baş im spas' })).toEqual({ verdict: 'correct', accepted: true });
    expect(grade('translate', sentence, { text: 'ez bas im spas' })).toMatchObject({ verdict: 'typo', accepted: true });
    const soranî = { prompt: 'I am fine, thanks.', accepted: ['باشم، سوپاس.'] };
    expect(grade('translate', soranî, { text: 'باشم سوپاس' })).toEqual({ verdict: 'correct', accepted: true });
    expect(grade('listening', { accepted: ['Navê min Hamo ye.'] }, { text: 'Navê min Hamo ye' })).toEqual({ verdict: 'correct', accepted: true });
  });

  it('gives no credit for punctuation alone', () => {
    expect(grade('translate', { prompt: 'yes?', accepted: ['Erê?'] }, { text: '?' }).accepted).toBe(false);
  });
});

describe('checkAnswer — translate into English', () => {
  const tea = { ask: 'to-english', prompt: 'Ez çayê vedixwim.', accepted: ['I’m drinking the tea.', 'I am drinking the tea.', 'I drink tea.'] };

  it('takes an answer without "the", which Kurmanji does not say', () => {
    expect(grade('translate', tea, { text: 'I’m drinking tea' })).toEqual({ verdict: 'correct', accepted: true });
    expect(grade('translate', tea, { text: 'I drink the tea' })).toEqual({ verdict: 'correct', accepted: true });
  });

  it('takes a contraction spelled out, and one made from it', () => {
    expect(grade('translate', tea, { text: 'I am drinking tea.' }).accepted).toBe(true);
    const hungry = { ask: 'to-english', prompt: 'Ez birçî me.', accepted: ['I am hungry.'] };
    expect(grade('translate', hungry, { text: "I'm hungry" }).accepted).toBe(true);
  });

  it('still marks a different sentence wrong, with the first answer as the correction', () => {
    expect(grade('translate', tea, { text: 'I’m eating bread' })).toEqual({ verdict: 'wrong', accepted: false, correction: 'I’m drinking the tea.' });
    expect(grade('translate', tea, { text: 'the' }).accepted).toBe(false);
  });

  it('sets a wrong answer beside the accepted way of writing it that it shares most words with', () => {
    const milk = { ask: 'to-english', prompt: 'Hevalo şîr vedixwe.', accepted: ['Hevalo يشرب حليبا.', 'هيفالو يشرب حليبا.'] };
    expect(checkAnswer('translate', milk, { text: 'هيفالو يأكل حليبا.' }, 'seed', 'ar')).toEqual({ verdict: 'wrong', accepted: false, correction: 'هيفالو يشرب حليبا.' });
    expect(checkAnswer('translate', milk, { text: 'هيفالو يشرب حليب' }, 'seed', 'ar')).toEqual({ verdict: 'typo', accepted: true, correction: 'هيفالو يشرب حليبا.' });
    expect(grade('translate', tea, { text: 'I drink teas' })).toEqual({ verdict: 'wrong', accepted: false, correction: 'I drink tea.' });
  });

  it('leaves a Kurdish answer as strict as before', () => {
    const toKurdish = { ask: 'to-kurdish', prompt: 'I’m drinking the tea.', accepted: ['Ez çayê vedixwim.'] };
    expect(grade('translate', toKurdish, { text: 'Ez çay vedixwim' }).accepted).toBe(false);
  });
});

describe('checkAnswer — match_pairs', () => {
  const payload = {
    pairs: [
      { left: 'sêv', right: 'apple' },
      { left: 'av', right: 'water' },
      { left: 'nan', right: 'bread' },
    ],
  };

  it('says which meaning each card pairs with, after both sides are shuffled', () => {
    const seeds = Array.from({ length: 20 }, (_, i) => `session-${i}:exercise-1`);
    const pairs = new Set(payload.pairs.map((p) => `${p.left}=${p.right}`));
    const orders = new Set<string>();
    for (const seed of seeds) {
      const { lefts, rights, pairOf } = sanitizeExercise('match_pairs', payload, seed) as { lefts: string[]; rights: string[]; pairOf: number[] };
      expect(new Set(lefts.map((left, k) => `${left}=${rights[pairOf[k]!]}`))).toEqual(pairs);
      expect(sanitizeExercise('match_pairs', payload, seed)).toEqual({ lefts, rights, pairOf });
      orders.add(`${lefts.join()}|${rights.join()}`);
    }
    expect(orders.size).toBeGreaterThan(5);
  });

  it('pairs cards that read the same by their pairs, not their texts', () => {
    const twins = { pairs: [{ left: 'A', right: 'a (capital)' }, { left: 'a', right: 'a (small)' }, { left: 'b', right: 'b' }] };
    for (const seed of ['s1:e', 's2:e', 's3:e']) {
      const { lefts, rights, pairOf } = sanitizeExercise('match_pairs', twins, seed) as { lefts: string[]; rights: string[]; pairOf: number[] };
      expect(lefts.map((left, k) => `${left}=${rights[pairOf[k]!]}`).sort()).toEqual(['A=a (capital)', 'a=a (small)', 'b=b']);
    }
  });

  it('accepts a fully correct matching regardless of order', () => {
    const res = grade('match_pairs', payload, {
      matches: [
        { left: 'nan', right: 'bread' },
        { left: 'sêv', right: 'apple' },
        { left: 'av', right: 'water' },
      ],
    });
    expect(res).toEqual({ verdict: 'correct', accepted: true });
  });

  it('rejects any wrong pairing', () => {
    const res = grade('match_pairs', payload, {
      matches: [
        { left: 'sêv', right: 'water' },
        { left: 'av', right: 'apple' },
        { left: 'nan', right: 'bread' },
      ],
    });
    expect(res.accepted).toBe(false);
  });

  it('answers a wrong matching with every right pair', () => {
    const res = grade('match_pairs', payload, {
      matches: [
        { left: 'sêv', right: 'water' },
        { left: 'av', right: 'apple' },
        { left: 'nan', right: 'bread' },
      ],
    });
    expect(res).toEqual({ verdict: 'wrong', accepted: false, correction: 'sêv = apple, av = water, nan = bread' });
  });

  it('rejects incomplete matches', () => {
    const res = grade('match_pairs', payload, {
      matches: [{ left: 'sêv', right: 'apple' }],
    });
    expect(res.accepted).toBe(false);
  });

  it('rejects one right pair sent twice in place of another', () => {
    const res = grade('match_pairs', payload, {
      matches: [
        { left: 'sêv', right: 'apple' },
        { left: 'sêv', right: 'apple' },
        { left: 'nan', right: 'bread' },
      ],
    });
    expect(res.accepted).toBe(false);
  });

  it('accepts a card sent back in another case, as before', () => {
    const res = grade('match_pairs', payload, {
      matches: [
        { left: 'Sêv', right: 'Apple' },
        { left: 'av', right: 'water' },
        { left: 'NAN', right: 'bread' },
      ],
    });
    expect(res).toEqual({ verdict: 'correct', accepted: true });
  });

  /**
   * Cards with the same grading key are still different cards: the letters h and e, or a capital and a small letter in
   * an alphabet lesson.
   */
  it('grades cards that share a grading key by what they are', () => {
    const letters = {
      pairs: [
        { left: 'ھ', right: 'h' },
        { left: 'ە', right: 'e' },
      ],
    };
    expect(grade('match_pairs', letters, { matches: letters.pairs })).toEqual({ verdict: 'correct', accepted: true });
    expect(
      grade('match_pairs', letters, {
        matches: [
          { left: 'ھ', right: 'e' },
          { left: 'ە', right: 'h' },
        ],
      }).accepted,
    ).toBe(false);

    const cases = {
      pairs: [
        { left: 'A', right: 'capital' },
        { left: 'a', right: 'small' },
      ],
    };
    expect(grade('match_pairs', cases, { matches: [...cases.pairs].reverse() })).toEqual({
      verdict: 'correct',
      accepted: true,
    });
    expect(
      grade('match_pairs', cases, {
        matches: [
          { left: 'A', right: 'small' },
          { left: 'a', right: 'capital' },
        ],
      }).accepted,
    ).toBe(false);

    // two words that differ only in a final ھ / ە: each card is still itself…
    const endings = {
      pairs: [
        { left: 'خانھ', right: 'one' },
        { left: 'خانە', right: 'two' },
      ],
    };
    expect(grade('match_pairs', endings, { matches: endings.pairs }).accepted).toBe(true);
    // …and a re-encoded card that could be either is not guessed at
    expect(
      grade('match_pairs', endings, {
        matches: [
          { left: 'خانه', right: 'one' },
          { left: 'خانە', right: 'two' },
        ],
      }).accepted,
    ).toBe(false);
  });
});

describe('listening', () => {
  const payload = {
    audioUrl: 'https://cdn.kurda.app/audio/sev.mp3',
    prompt: 'Type what you hear',
    accepted: ['sêv'],
  };

  // the audioUrl became optional: a studio recording of the first accepted
  // transcription is played when the payload has no clip of its own
  it('validates a well-formed payload, with or without its own audioUrl, and rejects a missing transcription', () => {
    expect(() => validateExercisePayload('listening', payload)).not.toThrow();
    expect(() => validateExercisePayload('listening', { accepted: ['sêv'] })).not.toThrow();
    expect(() => validateExercisePayload('listening', { audioUrl: payload.audioUrl })).toThrow();
    expect(() => validateExercisePayload('listening', { audioUrl: '', accepted: ['sêv'] })).toThrow();
  });

  it('sanitization exposes the audio + prompt but never the transcription', () => {
    const safe = sanitizeExercise('listening', payload, 'seed');
    expect(safe).toEqual({ audioUrl: payload.audioUrl, prompt: payload.prompt });
    expect(JSON.stringify(safe)).not.toContain('accepted');
    expect(JSON.stringify(safe)).not.toContain('sêv');
  });

  it('grades the transcription diacritic-tolerantly (like translate)', () => {
    expect(grade('listening', payload, { text: 'sêv' })).toMatchObject({ verdict: 'correct', accepted: true });
    expect(grade('listening', payload, { text: 'sev' })).toMatchObject({ verdict: 'typo', accepted: true, correction: 'sêv' });
    expect(grade('listening', payload, { text: 'av' })).toMatchObject({ verdict: 'wrong', accepted: false });
  });
});

describe('speaking', () => {
  const payload = { prompt: 'Say: Ez baş im', reference: 'Ez baş im' };

  it('validates a well-formed payload and rejects a missing reference', () => {
    expect(() => validateExercisePayload('speaking', payload)).not.toThrow();
    expect(() => validateExercisePayload('speaking', { prompt: 'Say it' })).toThrow();
  });

  it('sanitization exposes the prompt but never the reference', () => {
    const safe = sanitizeExercise('speaking', payload, 'seed');
    expect(safe).toEqual({ prompt: payload.prompt });
    expect(JSON.stringify(safe)).not.toContain('reference');
  });

  /** Nothing on the server can hear a recording, so the learner rates it after comparing with the native model. */
  it('grades by the learner’s own rating: good, close, try again', () => {
    const key = { audioKey: 'speaking/abc.m4a' };
    expect(grade('speaking', payload, { ...key, selfRating: 'good' })).toEqual({
      verdict: 'correct',
      accepted: true,
    });
    expect(grade('speaking', payload, { ...key, selfRating: 'close' })).toEqual({
      verdict: 'typo',
      accepted: true,
      correction: 'Ez baş im',
    });
    expect(grade('speaking', payload, { ...key, selfRating: 'retry' })).toEqual({
      verdict: 'wrong',
      accepted: false,
      correction: 'Ez baş im',
    });
  });

  it('a client from before self-rating gets "almost", neither a pass nor a fail', () => {
    expect(grade('speaking', payload, { audioKey: 'speaking/abc.m4a' })).toMatchObject({
      verdict: 'typo',
      accepted: true,
    });
  });

  it('rejects a rating outside the three', () => {
    expect(grade('speaking', payload, { audioKey: 'speaking/abc.m4a', selfRating: 'perfect' })).toEqual({
      verdict: 'wrong',
      accepted: false,
    });
  });

  it('an empty audioKey is wrong, not a silent pass', () => {
    // schema requires a non-empty key, so a blank submission is rejected → wrong
    expect(grade('speaking', payload, { audioKey: '' })).toMatchObject({ accepted: false });
    expect(grade('speaking', payload, { audioKey: '', selfRating: 'good' })).toMatchObject({ accepted: false });
  });

  it('takes the rating alone: the recording never leaves the learner’s device', () => {
    expect(grade('speaking', payload, { selfRating: 'good' })).toMatchObject({ verdict: 'correct', accepted: true });
    expect(grade('speaking', payload, { selfRating: 'retry' })).toMatchObject({ verdict: 'wrong', accepted: false });
    // nothing at all is a skipped take, never a pass
    expect(grade('speaking', payload, {})).toMatchObject({ verdict: 'wrong', accepted: false });
  });
});

describe('writing', () => {
  const payload = {
    prompt: 'Translate: I am learning Kurdish',
    accepted: ['Ez fêrî kurdî dibim'],
  };

  it('validates payload and sanitization hides the accepted answers', () => {
    expect(() => validateExercisePayload('writing', payload)).not.toThrow();
    const safe = sanitizeExercise('writing', payload, 'seed');
    expect(safe).toEqual({ prompt: payload.prompt });
    expect(JSON.stringify(safe)).not.toContain('Ez fêrî');
  });

  it('accepts despite case, punctuation and extra whitespace', () => {
    expect(grade('writing', payload, { text: '  ez fêrî  kurdî dibim. ' })).toMatchObject({
      verdict: 'correct',
      accepted: true,
    });
  });

  it('flags a diacritic slip as an accepted typo', () => {
    expect(grade('writing', payload, { text: 'Ez feri kurdi dibim' })).toMatchObject({
      verdict: 'typo',
      accepted: true,
      correction: 'Ez fêrî kurdî dibim',
    });
  });

  it('gives no credit for pasting the prompt back', () => {
    expect(grade('writing', payload, { text: 'Translate: I am learning Kurdish' })).toMatchObject({
      verdict: 'wrong',
      accepted: false,
    });
  });

  it('marks a genuinely wrong answer wrong', () => {
    expect(grade('writing', payload, { text: 'Ez nizanim' })).toMatchObject({ accepted: false });
  });
});

/**
 * ê and e, ş and s tell Kurmancî words apart (sêv apple, sev nothing; şer war, ser head), so a spelling or dictation
 * item can ask for the exact letter.
 */
describe('who records an item (voice)', () => {
  const items: Array<[ExerciseType, Record<string, unknown>]> = [
    ['multiple_choice', { say: 'Sêv', prompt: '"Sêv" çi ye?', options: ['apple', 'bread'], correctIndex: 0 }],
    ['translate', { prompt: 'I am Hamo', accepted: ['Ez Hamo me'] }],
    ['match_pairs', { pairs: [{ left: 'av', right: 'water' }, { left: 'nan', right: 'bread' }] }],
    ['listening', { accepted: ['Ez baş im'] }],
    ['speaking', { prompt: 'Say: hello', reference: 'Silav' }],
    ['writing', { prompt: 'Write: my name is Xezo', accepted: ['Navê min Xezo ye'] }],
  ];

  it.each(items)('%s keeps a voice in its stored payload, and takes none as well', (type, payload) => {
    for (const voice of ['hamo', 'xezo', 'hevalo']) {
      expect(validateExercisePayload(type, { ...payload, voice })).toMatchObject({ voice });
    }
    expect(validateExercisePayload(type, payload)).not.toHaveProperty('voice');
  });

  it.each(items)('%s refuses a voice that is not one of the characters', (type, payload) => {
    let err: unknown;
    try {
      validateExercisePayload(type, { ...payload, voice: 'kawa' });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(InvalidExercisePayloadError);
    expect((err as InvalidExercisePayloadError).issues.map((i) => i.path)).toEqual(['voice']);
  });

  it.each(items)('%s sends no voice to the learner: the recording says who is heard', (type, payload) => {
    expect(sanitizeExercise(type, { ...payload, voice: 'hamo' }, SEED)).not.toHaveProperty('voice');
  });

  it('is not part of a conversation, whose lines are each their part’s', () => {
    const conversation = {
      id: 'roadtest01',
      speakers: [{ character: 'hamo' }, { character: 'xezo' }],
      lines: [
        { speaker: 0, text: 'Silav!' },
        { speaker: 1, text: 'Silav, Hamo!' },
      ],
      prompt: 'Who speaks first?',
      options: ['Hamo', 'Xezo'],
      correctIndex: 0,
    };
    expect(validateExercisePayload('conversation', { ...conversation, voice: 'hamo' })).not.toHaveProperty('voice');
  });
});

describe('strict spelling', () => {
  const translate = { prompt: 'war', accepted: ['şer'], strict: true };
  const listening = { audioUrl: 'https://cdn.kurda.app/audio/ser.mp3', accepted: ['şer'], strict: true };
  const writing = { prompt: 'Write: I am learning Kurdish', accepted: ['Ez fêrî kurdî dibim'], strict: true };

  it('is accepted by the payload schemas, optional and boolean', () => {
    expect(() => validateExercisePayload('translate', translate)).not.toThrow();
    expect(() => validateExercisePayload('listening', listening)).not.toThrow();
    expect(() => validateExercisePayload('writing', writing)).not.toThrow();
    expect(() => validateExercisePayload('translate', { ...translate, strict: 'yes' })).toThrow();
  });

  it('names a diacritic slip as a typo but does not accept it', () => {
    expect(grade('translate', translate, { text: 'ser' })).toEqual({ verdict: 'typo', accepted: false, correction: 'şer' });
    expect(grade('listening', listening, { text: 'ser' })).toEqual({ verdict: 'typo', accepted: false, correction: 'şer' });
    expect(grade('writing', writing, { text: 'ez feri kurdi dibim' })).toEqual({
      verdict: 'typo',
      accepted: false,
      correction: 'Ez fêrî kurdî dibim',
    });
  });

  it('still accepts the right spelling, whatever its case and spacing', () => {
    expect(grade('translate', translate, { text: ' ŞER ' })).toEqual({ verdict: 'correct', accepted: true });
    expect(grade('writing', writing, { text: 'Ez fêrî kurdî dibim!' })).toEqual({ verdict: 'correct', accepted: true });
  });

  it('leaves the lenient default as it was', () => {
    const lenient = { prompt: 'war', accepted: ['şer'] };
    expect(grade('translate', lenient, { text: 'ser' })).toEqual({ verdict: 'typo', accepted: true, correction: 'şer' });
    expect(grade('translate', { ...lenient, strict: false }, { text: 'ser' })).toMatchObject({ accepted: true });
  });

  it('keeps a wrong word wrong', () => {
    expect(grade('translate', translate, { text: 'av' })).toMatchObject({ verdict: 'wrong', accepted: false });
  });
});

/** Persian-keyboard spelling of ە inside a word: heh + zero-width non-joiner. */
const ZWNJ = '‌';

/**
 * A Soranî answer typed on an Arabic or Persian keyboard is the same word in different code points (ك for ک, ي for ی, ه
 * for ە word-finally, ه + ZWNJ for ە inside a word); graded on the letters, it is right.
 */
describe('Soranî answers typed on an Arabic or Persian keyboard', () => {
  it('translate accepts them as correct, not as typos', () => {
    const payload = { prompt: 'Good morning', accepted: ['بەیانی باش'] };
    expect(grade('translate', payload, { text: `به${ZWNJ}ياني باش` })).toEqual({ verdict: 'correct', accepted: true });
    const kurdistan = { prompt: 'Kurdistan', accepted: ['کوردستان'] };
    expect(grade('translate', kurdistan, { text: 'كوردستان' })).toEqual({ verdict: 'correct', accepted: true });
  });

  it('listening accepts them, and strict items too — they are not diacritic slips', () => {
    const payload = { audioUrl: 'https://cdn.kurda.app/audio/ewe.mp3', accepted: ['ئەمە'], strict: true };
    expect(grade('listening', payload, { text: `ئه${ZWNJ}مه` })).toEqual({ verdict: 'correct', accepted: true });
  });

  it('writing accepts them, with Arabic-script punctuation ignored', () => {
    const payload = { prompt: 'How are you?', accepted: ['چۆنی؟'] };
    expect(grade('writing', payload, { text: 'چۆني' })).toEqual({ verdict: 'correct', accepted: true });
    expect(grade('writing', payload, { text: 'چۆنی ؟' })).toEqual({ verdict: 'correct', accepted: true });
  });

  it('match pairs accepts a pair sent back in other code points', () => {
    const payload = {
      pairs: [
        { left: 'خانە', right: 'house' },
        { left: 'کتێب', right: 'book' },
      ],
    };
    expect(
      grade('match_pairs', payload, {
        matches: [
          { left: 'خانه', right: 'house' },
          { left: 'كتێب', right: 'book' },
        ],
      }),
    ).toEqual({ verdict: 'correct', accepted: true });
  });

  it('keeps different letters different: ڕ is not ر', () => {
    const payload = { prompt: 'deaf', accepted: ['کەڕ'] };
    expect(grade('translate', payload, { text: 'کەر' })).toMatchObject({ verdict: 'wrong', accepted: false });
  });
});

describe('revealExercise', () => {
  it('gives the question and the right answer of each kind of exercise', () => {
    expect(revealExercise('multiple_choice', { prompt: 'Sêv?', options: ['Bread', 'Apple'], correctIndex: 1 })).toEqual({
      prompt: 'Sêv?',
      correction: 'Apple',
    });
    expect(revealExercise('translate', { prompt: 'apple', accepted: ['sêv', 'sêvek'] })).toEqual({
      prompt: 'apple',
      correction: 'sêv',
    });
    expect(revealExercise('listening', { audioUrl: 'https://cdn.kurda.app/a.mp3', accepted: ['sêv'] })).toEqual({
      prompt: undefined,
      correction: 'sêv',
    });
    expect(revealExercise('speaking', { prompt: 'Say: I am fine', reference: 'Ez baş im' })).toEqual({
      prompt: 'Say: I am fine',
      correction: 'Ez baş im',
    });
    expect(
      revealExercise('match_pairs', {
        pairs: [
          { left: 'sêv', right: 'apple' },
          { left: 'av', right: 'water' },
        ],
      }),
    ).toEqual({ correction: 'sêv = apple, av = water' });
  });

  it('reveals nothing for a payload it cannot read', () => {
    expect(revealExercise('translate', { prompt: 'x' })).toEqual({});
  });
});

describe('say — the Kurdish to hear', () => {
  const payloads = {
    multiple_choice: { prompt: '"Hello" bi kurdî?', options: ['Silav', 'Spas', 'Na'], correctIndex: 0 },
    translate: { prompt: 'Thank you', accepted: ['Spas'] },
    match_pairs: { pairs: [{ left: 'av', right: 'water' }, { left: 'nan', right: 'bread' }] },
    listening: { accepted: ['sêv'] },
    speaking: { prompt: 'Say: hello', reference: 'Silav' },
    writing: { prompt: 'Write: I am fine', accepted: ['Ez baş im'] },
  } as const;

  it('is optional on every type, and bounded', () => {
    for (const [type, payload] of Object.entries(payloads)) {
      expect(() => validateExercisePayload(type as never, payload)).not.toThrow();
      expect(() => validateExercisePayload(type as never, { ...payload, say: 'Silav' })).not.toThrow();
      expect(() => validateExercisePayload(type as never, { ...payload, say: '' })).toThrow(InvalidExercisePayloadError);
      expect(() => validateExercisePayload(type as never, { ...payload, say: 'a'.repeat(301) })).toThrow(InvalidExercisePayloadError);
    }
  });

  it('is kept when a payload is validated, so it is stored', () => {
    expect(validateExercisePayload('multiple_choice', { ...payloads.multiple_choice, say: 'Silav' })).toMatchObject({ say: 'Silav' });
  });

  it('never reaches the learner with the exercise: on multiple choice it can be the answer', () => {
    for (const [type, payload] of Object.entries(payloads)) {
      const safe = sanitizeExercise(type as never, { ...payload, say: 'Silav-say' }, 'seed');
      expect(JSON.stringify(safe)).not.toContain('Silav-say');
    }
  });
});

describe('conversation', () => {
  const conversation = {
    id: 'nasin01',
    title: 'Nasîn',
    speakers: [{ character: 'xezo' }, { name: 'Hamo', character: 'hamo' }],
    lines: [
      { speaker: 0, text: 'Silav! Navê min Xezo ye.', en: 'Hello! My name is Xezo.' },
      { speaker: 1, text: 'Silav Xezo! Navê min Hamo ye.' },
      { speaker: 0, text: 'Tu ji ku derê yî?' },
      { speaker: 1, text: 'Ez ji Amedê me.', en: 'I am from Amed.' },
    ],
    prompt: 'Hamo ji ku derê ye?',
    options: ['Ji Amedê', 'Ji Hewlêrê', 'Ji Wanê'],
    correctIndex: 0,
  };
  const issues = (payload: unknown): string[] => {
    try {
      validateExercisePayload('conversation', payload);
      return [];
    } catch (err) {
      return (err as InvalidExercisePayloadError).issues.map((i) => `${i.path}: ${i.message}`);
    }
  };

  it('validates a conversation, with or without a title and translations', () => {
    expect(issues(conversation)).toEqual([]);
    const untitled: Record<string, unknown> = { ...conversation, lines: conversation.lines.map(({ speaker, text }) => ({ speaker, text })) };
    delete untitled.title;
    expect(issues(untitled)).toEqual([]);
  });

  it('refuses a line by nobody, a part that says nothing, one character in two parts, and a line with nothing to say', () => {
    expect(issues({ ...conversation, lines: [...conversation.lines, { speaker: 2, text: 'Silav' }] })).toEqual(['lines.4.speaker: must be one of the speakers']);
    expect(issues({ ...conversation, speakers: [...conversation.speakers, { character: 'hevalo' }] })).toEqual(['speakers.2: says nothing: give them a line or remove them']);
    expect(issues({ ...conversation, speakers: [{ character: 'hamo' }, { character: 'hamo' }] })).toEqual(['speakers.1.character: Hamo already has a part']);
    expect(issues({ ...conversation, lines: [...conversation.lines, { speaker: 1, text: '…?' }] })).toEqual(['lines.4.text: has nothing to say']);
  });

  it('refuses an id its recordings could not be filed under, a part with no character or an unknown one, and a right answer that is no option', () => {
    expect(issues({ ...conversation, id: 'Nasîn 1' })).toHaveLength(1);
    expect(issues({ ...conversation, speakers: [{ name: 'Rojda', character: 'kawa' }, { character: 'hamo' }] })).toEqual(['speakers.0.character: needs a character: Hevalo, Hamo or Xezo']);
    expect(issues({ ...conversation, speakers: [{ name: 'Rojda' }, { character: 'hamo' }] })).toEqual(['speakers.0.character: needs a character: Hevalo, Hamo or Xezo']);
    // a fourth part: there are only three characters to play them
    expect(issues({ ...conversation, speakers: [{ character: 'xezo' }, { character: 'hamo' }, { character: 'hevalo' }, { character: 'xezo' }] })[0]).toMatch(/^speakers: /);
    expect(issues({ ...conversation, correctIndex: 3 })).toEqual(['correctIndex: correctIndex must point at an option']);
  });

  it('lets a character talk with the learner, whose part is theirs alone, never a character’s and never on its own', () => {
    const withYou = { ...conversation, speakers: [{ character: 'hamo' }, { learner: true }] };
    expect(issues(withYou)).toEqual([]);
    expect(sanitizeExercise('conversation', withYou, SEED).speakers).toEqual([
      { name: 'Hamo', character: 'hamo' },
      { name: 'Tu', character: null, learner: true },
    ]);
    expect(issues({ ...conversation, speakers: [{ learner: true }, { learner: true }] })).toEqual([
      'speakers.1.learner: the learner already has a part',
      'speakers: needs a character for the learner to talk with',
    ]);
    expect(issues({ ...conversation, speakers: [{ character: 'hamo', learner: true }, { learner: true }] })).toEqual([
      'speakers.0.character: the learner’s own part has no character',
    ]);
  });

  it('sends and grades a talk with the learner as it was stored, whose part then reads `character: null`', () => {
    const stored = validateExercisePayload('conversation', { ...conversation, speakers: [{ character: 'hamo' }, { learner: true }] });
    expect(validateExercisePayload('conversation', stored)).toEqual(stored);
    const sent = sanitizeExercise('conversation', stored, SEED);
    expect(sent.speakers).toEqual([
      { name: 'Hamo', character: 'hamo' },
      { name: 'Tu', character: null, learner: true },
    ]);
    const right = (sent.options as string[]).indexOf(conversation.options[conversation.correctIndex]!);
    expect(checkAnswer('conversation', stored, { choice: right }, SEED).verdict).toBe('correct');
    // a part that is no character and not the learner’s is still refused, null or not
    expect(issues({ ...conversation, speakers: [{ character: null }, { character: 'hamo' }] })).toEqual(['speakers.0.character: needs a character: Hevalo, Hamo or Xezo']);
  });

  it('is sent with every line and its meaning, and the answers shuffled, never which is right', () => {
    const sent = sanitizeExercise('conversation', conversation, SEED);
    expect(sent).not.toHaveProperty('correctIndex');
    expect(sent).not.toHaveProperty('id');
    expect(sent.title).toBe('Nasîn');
    // each part is called by its character's name, whatever name was written
    expect(sent.speakers).toEqual([
      { name: 'Xezo', character: 'xezo' },
      { name: 'Hamo', character: 'hamo' },
    ]);
    expect(sent.lines).toEqual(conversation.lines);
    expect(sent.prompt).toBe('Hamo ji ku derê ye?');
    expect(sent.options).toEqual(optionOrder(3, SEED).map((i) => conversation.options[i]));
  });

  it('grades the question by the position the learner saw, as multiple choice does', () => {
    const right = optionOrder(3, SEED).indexOf(0);
    expect(grade('conversation', conversation, { choice: right })).toEqual({ verdict: 'correct', accepted: true });
    expect(grade('conversation', conversation, { choice: (right + 1) % 3 })).toEqual({ verdict: 'wrong', accepted: false, correction: 'Ji Amedê' });
    expect(grade('conversation', conversation, { text: 'Ji Amedê' })).toEqual({ verdict: 'wrong', accepted: false });
    expect(revealExercise('conversation', conversation)).toEqual({ prompt: 'Hamo ji ku derê ye?', correction: 'Ji Amedê' });
  });
});

describe('what an item asks', () => {
  const issues = (type: ExerciseType, payload: unknown): string[] => {
    try {
      validateExercisePayload(type, payload);
      return [];
    } catch (err) {
      return (err as InvalidExercisePayloadError).issues.map((i) => `${i.path}: ${i.message}`);
    }
  };

  it('sends its ask, its cue and the words it brings in, and never its answer', () => {
    const payload = {
      ask: 'meaning',
      say: 'Silav!',
      voice: 'hamo',
      new: [{ ku: 'silav', en: 'hello' }],
      cue: 'at the gate',
      prompt: 'Silav!',
      options: ['Hello!', 'Goodbye!'],
      correctIndex: 0,
    };
    expect(issues('multiple_choice', payload)).toEqual([]);
    const sent = sanitizeExercise('multiple_choice', payload, SEED);
    expect(sent).toMatchObject({ prompt: 'Silav!', ask: 'meaning', cue: 'at the gate', newWords: [{ ku: 'silav', en: 'hello' }] });
    expect(sent).not.toHaveProperty('correctIndex');
    expect(sent).not.toHaveProperty('new');
    // an item written before there were asks is sent as it always was
    expect(sanitizeExercise('translate', { prompt: 'Write: I am well.', accepted: ['Ez baş im.'] }, SEED)).toEqual({ prompt: 'Write: I am well.' });
  });

  it('takes only the asks its type can make', () => {
    expect(issues('translate', { ask: 'picture', prompt: 'Silav!', accepted: ['Hello!'] })[0]).toMatch(/^ask: /);
    expect(issues('speaking', { ask: 'repeat', prompt: 'Silav!', reference: 'Silav!' })).toEqual([]);
    expect(issues('listening', { ask: 'hear', accepted: ['Silav!'] })).toEqual([]);
  });

  it('offers a picture item only pictures the apps can draw', () => {
    const picture = { ask: 'picture', say: 'sêv', prompt: 'sêv', options: ['apple', 'bread', 'tea'], correctIndex: 0 };
    expect(issues('multiple_choice', picture)).toEqual([]);
    expect(issues('multiple_choice', { ...picture, options: ['apple', 'unicorn'] })).toEqual(['options.1: is not a word picture: unicorn']);
  });

  it('holds a missing word’s line to one gap, and its whole line to its answer in the gap', () => {
    const missing = { ask: 'missing', say: 'Ez baş im.', prompt: 'Ez ___ im.', options: ['baş', 'tu', 'na'], correctIndex: 0 };
    expect(issues('multiple_choice', missing)).toEqual([]);
    expect(issues('multiple_choice', { ...missing, prompt: 'Ez baş im.' })).toEqual(['prompt: a missing-word line holds exactly one ___']);
    expect(issues('multiple_choice', { ...missing, prompt: 'Ez ___ ___.' })).toEqual(['prompt: a missing-word line holds exactly one ___']);
    expect(issues('multiple_choice', { ...missing, correctIndex: 1 })).toEqual(['say: is the line with its answer in the gap']);
    const typed = { ask: 'missing', say: 'Ez baş im.', cue: 'I am well.', prompt: 'Ez ___ im.', accepted: ['baş'] };
    expect(issues('writing', typed)).toEqual([]);
    expect(issues('writing', { ...typed, accepted: ['xweş'] })).toEqual(['say: is the line with its answer in the gap']);
    // the gap's word is graded on its own
    expect(checkAnswer('writing', typed, { text: 'baş' }, SEED).verdict).toBe('correct');
  });

  it('keeps a cue to a few words and new words to a handful', () => {
    const base = { ask: 'to-english', say: 'Silav!', prompt: 'Silav!', accepted: ['Hello!'] };
    expect(issues('translate', { ...base, cue: 'x'.repeat(61) })[0]).toMatch(/^cue: /);
    expect(issues('translate', { ...base, new: Array.from({ length: 7 }, () => ({ ku: 'silav', en: 'hello' })) })[0]).toMatch(/^new: /);
  });
});
