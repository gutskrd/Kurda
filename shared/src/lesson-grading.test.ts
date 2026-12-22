import { describe, expect, it } from 'vitest';
import { gradeAnswer, gradingKey, selfRatingGrade, type AnswerCheck } from './lesson-grading.js';

/*
 * The verdicts the server's own grading tests expect (api content/exercises.test.ts), asked of the shared function the
 * server and the phone's offline lessons both grade with.
 */

const translate = (accepted: string[], extra: Partial<Extract<AnswerCheck, { type: 'translate' }>> = {}): AnswerCheck => ({ type: 'translate', accepted, ...extra });

describe('gradeAnswer — typed answers', () => {
  const apple = translate(['sêv', 'sêvek']);

  it('accepts an exact match, its case and spacing variants, and any listed answer', () => {
    expect(gradeAnswer(apple, { text: 'sêv' })).toEqual({ verdict: 'correct', accepted: true });
    expect(gradeAnswer(apple, { text: '  SÊV  ' }).verdict).toBe('correct');
    expect(gradeAnswer(apple, { text: 'sêvek' }).accepted).toBe(true);
  });

  it('flags a diacritic slip as an accepted typo, and a wrong word as wrong, each with the right answer', () => {
    expect(gradeAnswer(apple, { text: 'sev' })).toEqual({ verdict: 'typo', accepted: true, correction: 'sêv' });
    expect(gradeAnswer(apple, { text: 'banana' })).toEqual({ verdict: 'wrong', accepted: false, correction: 'sêv' });
  });

  it('gives nothing for an empty answer, punctuation alone or a malformed one', () => {
    expect(gradeAnswer(apple, { text: '' }).accepted).toBe(false);
    expect(gradeAnswer(translate(['Erê?']), { text: '?' }).accepted).toBe(false);
    expect(gradeAnswer(apple, { choice: 1 })).toEqual({ verdict: 'wrong', accepted: false });
    expect(gradeAnswer(apple, null)).toEqual({ verdict: 'wrong', accepted: false });
  });

  it('ignores punctuation, as an answer built from word tiles has none', () => {
    expect(gradeAnswer(translate(['Ez baş im, spas.']), { text: 'Ez baş im spas' })).toEqual({ verdict: 'correct', accepted: true });
    expect(gradeAnswer(translate(['باشم، سوپاس.']), { text: 'باشم سوپاس' })).toEqual({ verdict: 'correct', accepted: true });
    expect(gradeAnswer({ type: 'listening', accepted: ['Navê min Hamo ye.'] }, { text: 'Navê min Hamo ye' })).toEqual({ verdict: 'correct', accepted: true });
  });

  it('names a slip on a strict item a typo without accepting it', () => {
    expect(gradeAnswer(translate(['şer'], { strict: true }), { text: 'ser' })).toEqual({ verdict: 'typo', accepted: false, correction: 'şer' });
    expect(gradeAnswer({ type: 'listening', accepted: ['şer'], strict: true }, { text: 'ser' })).toEqual({ verdict: 'typo', accepted: false, correction: 'şer' });
    expect(gradeAnswer(translate(['şer'], { strict: true }), { text: ' ŞER ' })).toEqual({ verdict: 'correct', accepted: true });
  });

  it('takes a Soranî answer typed on an Arabic keyboard, and keeps different letters different', () => {
    expect(gradeAnswer(translate(['کوردستان']), { text: 'كوردستان' })).toEqual({ verdict: 'correct', accepted: true });
    expect(gradeAnswer(translate(['کەڕ']), { text: 'کەر' })).toMatchObject({ verdict: 'wrong', accepted: false });
  });
});

describe('gradeAnswer — meanings', () => {
  const tea = translate(['I’m drinking the tea.', 'I am drinking the tea.', 'I drink tea.'], { meaning: 'en' });

  it('takes an English answer without "the", or with a contraction spelled out', () => {
    expect(gradeAnswer(tea, { text: 'I’m drinking tea' })).toEqual({ verdict: 'correct', accepted: true });
    expect(gradeAnswer(tea, { text: 'I am drinking tea.' }).accepted).toBe(true);
    expect(gradeAnswer(translate(['I am hungry.'], { meaning: 'en' }), { text: "I'm hungry" }).accepted).toBe(true);
  });

  it('lets a Persian answer part or join its words any way', () => {
    const answer = translate(['چند تا سیب تازه‌اش را خورد؟'], { meaning: 'fa' });
    for (const text of ['چندتا سیب تازه اش را خورد', 'چند تا سیب تازه‌اش را خورد؟', 'چند تا سیب تازهاش را خورد']) expect(gradeAnswer(answer, { text }).verdict, text).toBe('correct');
    expect(gradeAnswer(answer, { text: 'چند تا سیب را خورد' }).verdict).toBe('wrong');
  });

  it('sets a wrong answer beside the accepted way it shares most words with', () => {
    expect(gradeAnswer(tea, { text: 'I’m eating bread' })).toEqual({ verdict: 'wrong', accepted: false, correction: 'I’m drinking the tea.' });
    expect(gradeAnswer(tea, { text: 'I drink teas' })).toEqual({ verdict: 'wrong', accepted: false, correction: 'I drink tea.' });
    const milk = translate(['Hevalo يشرب حليبا.', 'هيفالو يشرب حليبا.'], { meaning: 'ar' });
    expect(gradeAnswer(milk, { text: 'هيفالو يأكل حليبا.' })).toEqual({ verdict: 'wrong', accepted: false, correction: 'هيفالو يشرب حليبا.' });
    expect(gradeAnswer(milk, { text: 'هيفالو يشرب حليب' })).toEqual({ verdict: 'typo', accepted: true, correction: 'هيفالو يشرب حليبا.' });
  });

  it('leaves a Kurdish answer as strict as before', () => {
    expect(gradeAnswer(translate(['Ez çayê vedixwim.']), { text: 'Ez çay vedixwim' }).accepted).toBe(false);
  });
});

describe('gradeAnswer — writing', () => {
  const writing: AnswerCheck = { type: 'writing', prompt: 'Write: I am learning Kurdish', accepted: ['Ez fêrî kurdî dibim'] };

  it('accepts despite case, punctuation and spacing, and a slip as a typo', () => {
    expect(gradeAnswer(writing, { text: 'ez fêrî  kurdî dibim!' })).toEqual({ verdict: 'correct', accepted: true });
    expect(gradeAnswer(writing, { text: 'ez feri kurdi dibim' })).toMatchObject({ verdict: 'typo', accepted: true });
  });

  it('gives no credit for pasting the prompt back', () => {
    expect(gradeAnswer(writing, { text: 'Write: I am learning Kurdish' })).toEqual({ verdict: 'wrong', accepted: false, correction: 'Ez fêrî kurdî dibim' });
  });
});

describe('gradeAnswer — choices', () => {
  const choice: AnswerCheck = { type: 'multiple_choice', correct: 2, correction: 'Apple' };

  it('grades by the place the learner saw, with the right option beside a miss', () => {
    expect(gradeAnswer(choice, { choice: 2 })).toMatchObject({ verdict: 'correct', accepted: true });
    expect(gradeAnswer(choice, { choice: 0 })).toEqual({ verdict: 'wrong', accepted: false, correction: 'Apple' });
    expect(gradeAnswer({ ...choice, type: 'conversation' }, { choice: 2 }).accepted).toBe(true);
  });

  it('treats a place past the options or a malformed answer as wrong', () => {
    expect(gradeAnswer(choice, { choice: 9 }).accepted).toBe(false);
    expect(gradeAnswer(choice, { choice: -1 })).toEqual({ verdict: 'wrong', accepted: false });
    expect(gradeAnswer(choice, { choice: 'Apple' })).toEqual({ verdict: 'wrong', accepted: false });
  });
});

describe('gradeAnswer — match pairs', () => {
  const pairs: AnswerCheck = {
    type: 'match_pairs',
    pairs: [
      { left: 'sêv', right: 'apple' },
      { left: 'nan', right: 'bread' },
    ],
  };

  it('accepts a full matching in any order, and a card sent back in other code points', () => {
    const made = { matches: [{ left: 'nan', right: 'bread' }, { left: 'SÊV', right: 'apple' }] };
    expect(gradeAnswer(pairs, made)).toEqual({ verdict: 'correct', accepted: true });
    const sorani: AnswerCheck = { type: 'match_pairs', pairs: [{ left: 'خانە', right: 'house' }, { left: 'کتێب', right: 'book' }] };
    expect(gradeAnswer(sorani, { matches: [{ left: 'خانه', right: 'house' }, { left: 'كتێب', right: 'book' }] }).accepted).toBe(true);
  });

  it('refuses a wrong, an incomplete or a doubled matching, answering with every right pair', () => {
    const wrong = { matches: [{ left: 'sêv', right: 'bread' }, { left: 'nan', right: 'apple' }] };
    expect(gradeAnswer(pairs, wrong)).toEqual({ verdict: 'wrong', accepted: false, correction: 'sêv = apple, nan = bread' });
    expect(gradeAnswer(pairs, { matches: [{ left: 'sêv', right: 'apple' }] }).accepted).toBe(false);
    expect(gradeAnswer(pairs, { matches: [{ left: 'sêv', right: 'apple' }, { left: 'sêv', right: 'apple' }] }).accepted).toBe(false);
  });
});

describe('gradeAnswer — speaking', () => {
  const speaking: AnswerCheck = { type: 'speaking', reference: 'Ez baş im' };

  it('grades by the learner’s own rating: good, close, try again', () => {
    expect(gradeAnswer(speaking, { selfRating: 'good' })).toMatchObject({ verdict: 'correct', accepted: true });
    expect(gradeAnswer(speaking, { selfRating: 'close' })).toEqual({ verdict: 'typo', accepted: true, correction: 'Ez baş im' });
    expect(gradeAnswer(speaking, { selfRating: 'retry' })).toEqual({ verdict: 'wrong', accepted: false, correction: 'Ez baş im' });
  });

  it('never passes nothing, and gives a client from before ratings an "almost"', () => {
    expect(gradeAnswer(speaking, {})).toEqual({ verdict: 'wrong', accepted: false });
    expect(gradeAnswer(speaking, { selfRating: 'great' }).accepted).toBe(false);
    expect(gradeAnswer(speaking, { audioKey: 'speaking/take.m4a' })).toMatchObject({ verdict: 'typo', accepted: true });
    expect(selfRatingGrade(undefined)).toEqual({ verdict: 'typo', accepted: true });
  });
});

describe('gradingKey', () => {
  it('reads punctuation as space and collapses spacing', () => {
    expect(gradingKey('  Ez baş im, spas!  ')).toBe('ez baş im spas');
    expect(gradingKey('چۆنی ؟')).toBe(gradingKey('چۆنی'));
  });
});
