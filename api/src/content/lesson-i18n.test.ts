import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExerciseType } from './repository.js';
import {
  checkAnswerIn,
  englishTexts,
  exerciseIn,
  learnerLang,
  lessonGlossary,
  lessonText,
  newWordsIn,
  parseLessonCatalogue,
  readLessonCatalogues,
  revealExerciseIn,
  titleIn,
  titleLang,
  untranslatedTexts,
  inEveryLanguage,
  useLessonCatalogues,
  type MissingLessonText,
} from './lesson-i18n.js';
import { deliverExercises } from './deliver.js';
import { glossaryKey } from './road-glossary.js';

const FIXTURES = new URL('./fixtures/lesson-i18n/', import.meta.url);
const log = vi.fn<(m: MissingLessonText) => void>();

beforeEach(() => {
  log.mockClear();
  useLessonCatalogues({ from: FIXTURES, log });
});

afterAll(() => useLessonCatalogues({ from: new URL('../../content/lessons/road/i18n/', import.meta.url), log: () => undefined }));

const meaning = {
  ask: 'meaning',
  say: 'Ez sêvê dixwim.',
  prompt: 'Ez sêvê dixwim.',
  options: ['I’m eating the apple.', 'I’m drinking tea.', 'I’m eating bread.'],
  correctIndex: 0,
  new: [{ ku: 'sêv', en: 'apple' }],
};
const toEnglish = { ask: 'to-english', say: 'Ez sêvê dixwim.', prompt: 'Ez sêvê dixwim.', accepted: ['I’m eating the apple.', 'I eat the apple.'] };
const toKurdish = { ask: 'to-kurdish', prompt: 'I’m drinking tea.', cue: 'to two people', accepted: ['Ez çayê vedixwim.'] };
const pairs = { pairs: [{ left: 'sêv', right: 'apple' }, { left: 'çay', right: 'tea' }, { left: 'av', right: 'water' }] };
const conversation = {
  id: 'lessonlangtalk',
  speakers: [{ name: 'Hamo', character: 'hamo' }, { learner: true }],
  lines: [
    { speaker: 1, text: 'Silav, Hamo!', en: 'Hello, Hamo!' },
    { speaker: 0, text: 'Silav! Çay?', en: 'Hello! Tea?' },
    { speaker: 1, text: 'Erê, spas!', en: 'Yes, thanks!' },
  ],
  prompt: 'What does Hamo give you?',
  options: ['Tea', 'Water'],
  correctIndex: 0,
};

describe('the catalogues', () => {
  it('are read one per language from their folder', () => {
    const read = readLessonCatalogues(FIXTURES);
    expect([...read.keys()].sort()).toEqual(['ar', 'de', 'tr']);
    expect(read.get('de')!.strings.get('Hello')).toBe('Hallo');
    expect(read.get('de')!.glossary.get(glossaryKey('Sêv'))).toEqual(['Apfel']);
  });

  it('refuse a file that is not one, saying where', () => {
    expect(() => parseLessonCatalogue({ locale: 'ku', strings: {} }, 'ku.json')).toThrow(/ku\.json: locale/);
    expect(() => parseLessonCatalogue({ locale: 'de', strings: { Hello: 3 } }, 'de.json')).toThrow(/de\.json: strings\.Hello/);
  });

  it('match a key whatever the composition of its letters', () => {
    const c = parseLessonCatalogue({ locale: 'de', strings: { 'Hêvî': 'Hoffnung' } });
    expect(c.strings.get('Hêvî'.normalize('NFC'))).toBe('Hoffnung');
  });
});

describe('englishTexts', () => {
  const paths = (type: ExerciseType, payload: unknown): string[] => englishTexts(type, payload).map((t) => `${t.kind === 'answers' ? 'answers:' : ''}${t.path.join('.')}`);

  it('names a meaning question’s options and new words, never its Kurdish line', () => {
    expect(paths('multiple_choice', meaning)).toEqual(['new.0.en', 'options.0', 'options.1', 'options.2']);
  });

  it('names the English line of a choose-the-Kurdish question, and only that', () => {
    expect(paths('multiple_choice', { ask: 'choose-kurdish', prompt: 'I’m drinking tea.', options: ['Ez çayê vedixwim.', 'Ez avê vedixwim.'], correctIndex: 0 })).toEqual(['prompt']);
  });

  it('leaves pictures, replies and missing words alone but their cues', () => {
    expect(paths('multiple_choice', { ask: 'picture', prompt: 'sêv', options: ['apple', 'tea'], correctIndex: 0 })).toEqual([]);
    expect(paths('multiple_choice', { ask: 'reply', prompt: 'Tu çawa yî?', options: ['Baş im.', 'Na.'], correctIndex: 0, cue: 'answer for Hevalo' })).toEqual(['cue']);
    expect(paths('multiple_choice', { ask: 'missing', prompt: 'Ez ___ dixwim.', options: ['sêvê', 'çayê'], correctIndex: 0, cue: 'I’m eating the apple.' })).toEqual(['cue']);
  });

  it('names a to-English item’s answers, and a to-Kurdish item’s line and cue', () => {
    expect(paths('translate', toEnglish)).toEqual(['answers:accepted']);
    expect(paths('translate', toKurdish)).toEqual(['cue', 'prompt']);
    expect(paths('writing', { ask: 'to-kurdish', prompt: 'What is this?', accepted: ['Ev çi ye?'] })).toEqual(['prompt']);
    expect(paths('writing', { ask: 'missing', prompt: 'Ez niha li Sêvanê ___.', cue: 'I live in Sêvan now.', accepted: ['dijîm'] })).toEqual(['cue']);
  });

  it('names match cards’ meanings, and nothing of what is heard or repeated', () => {
    expect(paths('match_pairs', pairs)).toEqual(['pairs.0.right', 'pairs.1.right', 'pairs.2.right']);
    expect(paths('listening', { ask: 'hear', accepted: ['Ez sêvê dixwim.'] })).toEqual([]);
    expect(paths('speaking', { ask: 'repeat', prompt: 'Silav!', reference: 'Silav!' })).toEqual([]);
  });

  it('names a conversation’s translations, and its question and answers when asked in English', () => {
    expect(paths('conversation', conversation)).toEqual(['lines.0.en', 'lines.1.en', 'lines.2.en', 'prompt', 'options.0', 'options.1']);
    const inKurdish = { ...conversation, prompt: 'Hamo çi dide te?', options: ['Çay.', 'Av.'] };
    expect(paths('conversation', inKurdish)).toEqual(['lines.0.en', 'lines.1.en', 'lines.2.en']);
    // a question that quotes Kurdish is still asked in English
    expect(paths('conversation', { ...conversation, prompt: 'You ask “Ew çi ye?” What does Hamo answer?' })).toContain('prompt');
  });
});

describe('exerciseIn', () => {
  it('puts every English text of each type into the language, and no Kurdish', () => {
    const mc = exerciseIn('de', 'multiple_choice', meaning, 'kurmanji');
    expect(mc.meaningLang).toBe('de');
    expect(mc.payload).toMatchObject({ prompt: 'Ez sêvê dixwim.', say: 'Ez sêvê dixwim.', options: ['Ich esse den Apfel.', 'Ich trinke Tee.', 'Ich esse Brot.'], correctIndex: 0, new: [{ ku: 'sêv', en: 'Apfel' }] });
    expect(exerciseIn('de', 'translate', toEnglish, 'kurmanji').payload).toMatchObject({ prompt: 'Ez sêvê dixwim.', accepted: ['Ich esse den Apfel.', 'Ich esse einen Apfel.', 'Ich esse Äpfel.'] });
    expect(exerciseIn('de', 'translate', toKurdish, 'kurmanji').payload).toMatchObject({ prompt: 'Ich trinke Tee.', cue: 'zu zwei Personen', accepted: ['Ez çayê vedixwim.'] });
    expect(exerciseIn('de', 'match_pairs', pairs, 'kurmanji').payload).toEqual({ pairs: [{ left: 'sêv', right: 'Apfel' }, { left: 'çay', right: 'Tee' }, { left: 'av', right: 'Wasser' }] });
    expect(exerciseIn('de', 'conversation', conversation, 'kurmanji').payload).toMatchObject({
      lines: [{ text: 'Silav, Hamo!', en: 'Hallo, Hamo!' }, { text: 'Silav! Çay?', en: 'Hallo! Tee?' }, { text: 'Erê, spas!', en: 'Ja, danke!' }],
      prompt: 'Was gibt Hamo dir?',
      options: ['Tee', 'Wasser'],
    });
  });

  it('never changes the stored payload', () => {
    const before = JSON.stringify(meaning);
    exerciseIn('de', 'multiple_choice', meaning, 'kurmanji');
    expect(JSON.stringify(meaning)).toBe(before);
  });

  it('leaves English as it is, and so a language with no catalogue yet', () => {
    expect(exerciseIn('en', 'multiple_choice', meaning, 'kurmanji')).toEqual({ payload: meaning, meaningLang: 'en' });
    expect(exerciseIn('fr', 'multiple_choice', meaning, 'kurmanji')).toEqual({ payload: meaning, meaningLang: 'en' });
  });

  it('leaves a Soranî course’s items English, its Kurdish and meanings being told apart by script', () => {
    expect(exerciseIn('ar', 'match_pairs', pairs, 'sorani')).toEqual({ payload: pairs, meaningLang: 'en' });
  });

  it('falls back to English for a text not translated yet, saying so once however often it is shown', () => {
    const untranslated = { ...meaning, options: ['I’m eating the apple.', 'I’m eating cheese.'] };
    for (let i = 0; i < 3; i++) expect(exerciseIn('de', 'multiple_choice', untranslated, 'kurmanji').payload).toMatchObject({ options: ['Ich esse den Apfel.', 'I’m eating cheese.'] });
    expect(log.mock.calls.filter(([m]) => m.text === 'I’m eating cheese.')).toEqual([[{ lang: 'de', kind: 'string', text: 'I’m eating cheese.' }]]);
  });

  it('keeps a to-English item whole in English until its answers are translated', () => {
    const later = { ...toEnglish, cue: 'to two people', accepted: ['I’m drinking tea.'] };
    expect(exerciseIn('de', 'translate', later, 'kurmanji')).toEqual({ payload: later, meaningLang: 'en' });
    expect(log).toHaveBeenCalledWith({ lang: 'de', kind: 'answers', text: 'I’m drinking tea.' });
  });
});

describe('titles, notes and words', () => {
  it('come in the language, English where not translated', () => {
    expect(lessonText('de', 'Hello')).toBe('Hallo');
    expect(lessonText('de', 'Goodbye')).toBe('Goodbye');
    expect(lessonText('en', 'Hello')).toBe('Hello');
    expect(lessonText('de', '**Ez sêvê dixwim.** I’m eating the apple: the verb comes last.')).toContain('**Ez sêvê dixwim.** Ich esse');
    expect(newWordsIn('de', [{ ku: 'sêv', en: 'apple' }])).toEqual([{ ku: 'sêv', en: 'Apfel' }]);
  });

  it('are read for the learner’s choice, else the app’s language, else English', () => {
    expect(learnerLang({ lesson_locale: 'de', app_locale: 'ku' })).toBe('de');
    expect(learnerLang({ lesson_locale: null, app_locale: 'ar' })).toBe('ar');
    expect(learnerLang({ lesson_locale: null, app_locale: 'ku' })).toBe('en');
    // a language whose catalogue is not there yet is read in English
    expect(learnerLang({ lesson_locale: 'fr', app_locale: 'fr' })).toBe('en');
  });

  it('are Kurmancî in the Kurmancî app, whatever language its lessons are explained in', () => {
    expect(titleLang({ lesson_locale: null, app_locale: 'ku' })).toBe('ku');
    expect(titleLang({ lesson_locale: 'de', app_locale: 'ku' })).toBe('ku');
    expect(titleLang({ lesson_locale: null, app_locale: 'de' })).toBe('de');
    expect(titleLang({ lesson_locale: 'de', app_locale: 'nl' })).toBe('de');
    expect(titleLang(undefined)).toBe('en');
    const title = { title_en: 'Hello', title_ku: 'Silav' };
    expect(titleIn('ku', title, 'kurmanji')).toBe('Silav');
    expect(titleIn('de', title, 'kurmanji')).toBe('Hallo');
    // one with no Kurmancî title falls back to English, and a Soranî course's stay English
    expect(titleIn('ku', { title_en: 'Hello', title_ku: '' }, 'kurmanji')).toBe('Hello');
    expect(titleIn('ku', title, 'sorani')).toBe('Hello');
  });

  it('give word taps the catalogue’s meanings, English only where a form is not translated', () => {
    const de = lessonGlossary('de');
    expect(de.words.get(glossaryKey('sêvê'))?.en).toEqual(['Apfel']);
    expect(lessonGlossary('de')).toBe(de);
    const english = lessonGlossary('en').words.get(glossaryKey('nan'));
    if (english) expect(de.words.get(glossaryKey('nan'))?.en).toEqual(english.en);
  });
});

describe('untranslatedTexts', () => {
  it('counts, per catalogue, a lesson’s English texts it has no translation for', () => {
    const exercises = [
      { type: 'multiple_choice' as const, payload: { ...meaning, options: ['I’m eating the apple.', 'I’m eating cheese.'] } },
      { type: 'translate' as const, payload: toEnglish },
    ];
    expect(untranslatedTexts('Hello', exercises)).toEqual([
      { lang: 'ar', texts: 1 },
      { lang: 'de', texts: 1 },
      // the Turkish one has neither the cheese nor the to-English item's answers
      { lang: 'tr', texts: 2 },
    ]);
    expect(untranslatedTexts('Hello', [{ type: 'translate', payload: toEnglish }]).find((u) => u.lang === 'de')).toBeUndefined();
  });
});

describe('checkAnswerIn', () => {
  const typed = (lang: Parameters<typeof checkAnswerIn>[0], payload: unknown, text: string) => checkAnswerIn(lang, 'translate', payload, { text }, 's:e', 'kurmanji');

  it('grades a to-English item in the learner’s language, leniently', () => {
    expect(typed('de', toEnglish, 'ich esse den apfel')).toEqual({ verdict: 'correct', accepted: true });
    expect(typed('de', toEnglish, 'Ich esse einen Apfel')).toEqual({ verdict: 'correct', accepted: true });
    expect(typed('de', toEnglish, 'Ich esse Aepfel')).toEqual({ verdict: 'correct', accepted: true });
    expect(typed('de', toEnglish, 'Ich esse Apfel.')).toMatchObject({ verdict: 'typo', accepted: true });
    expect(typed('de', toEnglish, 'Ich trinke Tee')).toEqual({ verdict: 'wrong', accepted: false, correction: 'Ich esse den Apfel.' });
    // the English answer is no longer the one asked for
    expect(typed('de', toEnglish, 'I’m eating the apple')).toMatchObject({ verdict: 'wrong' });
  });

  it('grades Arabic without its short vowels and in any alef', () => {
    expect(typed('ar', toEnglish, 'انا آكل التُّفّاحة')).toEqual({ verdict: 'correct', accepted: true });
    expect(typed('ar', toEnglish, 'اكل التفاحه')).toEqual({ verdict: 'correct', accepted: true });
  });

  it('grades Turkish with its own i', () => {
    const girl = { ask: 'to-english', say: 'Keç li vir e.', prompt: 'Keç li vir e.', accepted: ['The girl is here.'] };
    expect(typed('tr', girl, 'KIZ BURADA')).toEqual({ verdict: 'correct', accepted: true });
    expect(typed('tr', girl, 'kiz burada')).toMatchObject({ verdict: 'typo', accepted: true });
  });

  it('grades English exactly as before', () => {
    expect(typed('en', toEnglish, 'I am eating apple')).toEqual({ verdict: 'correct', accepted: true });
    expect(typed('fr', toEnglish, 'I eat the apple')).toEqual({ verdict: 'correct', accepted: true });
  });

  it('reads a choice in the order shown, whatever the language, and a match by the cards shown', () => {
    expect(checkAnswerIn('de', 'match_pairs', pairs, { matches: [{ left: 'sêv', right: 'Apfel' }, { left: 'çay', right: 'Tee' }, { left: 'av', right: 'Wasser' }] }, 's', 'kurmanji')).toEqual({ verdict: 'correct', accepted: true });
    expect(revealExerciseIn('de', 'multiple_choice', meaning, 'kurmanji')).toEqual({ prompt: 'Ez sêvê dixwim.', correction: 'Ich esse den Apfel.' });
  });
});

describe('deliverExercises in a language', () => {
  const db = { query: vi.fn(async () => ({ rows: [] })) } as never;
  const items = [
    { id: 'e1', type: 'multiple_choice' as const, payload: meaning, dialect: 'kurmanji' },
    { id: 'e2', type: 'translate' as const, payload: toEnglish, dialect: 'kurmanji' },
    { id: 'e3', type: 'match_pairs' as const, payload: pairs, dialect: 'kurmanji' },
  ];

  it('sends meanings, tiles and word taps in the learner’s language, and says which it is', async () => {
    const [mc, tr, mp] = await deliverExercises(db, 'session', items, 'de');
    expect(mc!.meaningLang).toBe('de');
    expect([...mc!.options!].sort()).toEqual(['Ich esse Brot.', 'Ich esse den Apfel.', 'Ich trinke Tee.']);
    expect(mc!.newWords).toEqual([{ ku: 'sêv', en: 'Apfel' }]);
    expect(tr!.bank).toEqual(expect.arrayContaining(['Ich', 'esse', 'den', 'Apfel']));
    expect(tr!.bank!.some((w) => /^(I’m|eating|the|apple)$/.test(w))).toBe(false);
    expect([...mp!.rights!].sort()).toEqual(['Apfel', 'Tee', 'Wasser']);
    expect(tr!.promptTokens!.find((t) => t.text === 'sêvê')?.meanings).toContain('Apfel');
  });

  it('sends Arabic tiles for an Arabic learner, never an English one among them', async () => {
    const [, tr] = await deliverExercises(db, 'session', items, 'ar');
    expect(tr!.meaningLang).toBe('ar');
    expect(tr!.bank).toEqual(expect.arrayContaining(['أنا', 'آكل', 'التفاحة']));
    expect(tr!.bank!.every((w) => /[؀-ۿ]/.test(w))).toBe(true);
  });

  it('sends English as before', async () => {
    const [mc] = await deliverExercises(db, 'session', items, 'en');
    expect(mc!.meaningLang).toBeUndefined();
    expect(mc!.options).toContain('I’m eating the apple.');
  });
});

describe('inEveryLanguage', () => {
  it('gives a text and its translations, an accepted answer’s first among them', () => {
    expect(inEveryLanguage(' I’m drinking tea. ')).toMatchObject({ en: 'I’m drinking tea.', de: 'Ich trinke Tee.' });
    useLessonCatalogues({ from: new Map([['de', parseLessonCatalogue({ locale: 'de', answers: { 'I play.': ['Ich spiele.', 'Ich spiel.'] } })]]) });
    expect(inEveryLanguage('I play.')).toEqual({ en: 'I play.', de: 'Ich spiele.' });
  });

  it('keeps English alone for a text nobody translated, without logging it', () => {
    expect(inEveryLanguage('The moon is not in the lessons.')).toEqual({ en: 'The moon is not in the lessons.' });
    expect(log).not.toHaveBeenCalled();
  });
});
