import { describe, expect, it } from 'vitest';
import { checkGameContent, contentHeadline, gameContentSchema, kurdishTexts, sameWords } from './content-check.js';
import { GAME_CONTENT_KINDS, meaningIn, meaningShown, roundLocale } from './content.js';
import { LEARN_GAMES, gameOfKind } from './registry.js';
import { LORE_KINDS, isLoreKind } from '../lore.js';

const en = (text: string) => ({ en: text });

describe('the content kinds', () => {
  it('each belongs to exactly one game, but the Stories’ collections, which belong to none', () => {
    for (const kind of GAME_CONTENT_KINDS) {
      expect(gameContentSchema(kind)).toBeDefined();
      if (isLoreKind(kind)) {
        expect(LEARN_GAMES.filter((g) => g.contentKinds.includes(kind)), kind).toHaveLength(0);
        expect(gameOfKind(kind)).toBeNull();
        continue;
      }
      expect(LEARN_GAMES.filter((g) => g.contentKinds.includes(kind)), kind).toHaveLength(1);
      expect(gameOfKind(kind)).not.toBeNull();
    }
    expect(LORE_KINDS.every((k) => (GAME_CONTENT_KINDS as readonly string[]).includes(k))).toBe(true);
  });
});

describe('checkGameContent', () => {
  it('stores a sentence with its other orders, trimmed and with defaults filled', () => {
    const res = checkGameContent('sentence', 'kmr', { ku: ' Ez diçim malê. ', meanings: en('I am going home.'), orders: ['Malê ez diçim'] });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.payload.ku).toBe('Ez diçim malê.');
      expect(res.payload.glosses).toEqual([]);
    }
  });

  it('refuses another order that is not the same words', () => {
    const res = checkGameContent('sentence', 'kmr', { ku: 'Ez diçim malê.', meanings: en('I am going home.'), orders: ['Ez diçim bazarê'] });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues.map((i) => i.path)).toEqual(['orders.0']);
  });

  it('refuses a sentence too short or too long for the tiles', () => {
    expect(checkGameContent('sentence', 'kmr', { ku: 'Silav!', meanings: en('Hello!') }).ok).toBe(false);
    const long = Array.from({ length: 11 }, () => 'gelek').join(' ');
    expect(checkGameContent('sentence', 'kmr', { ku: long, meanings: en('very') }).ok).toBe(false);
  });

  it('refuses Kurdish in the other variety’s script, so dialects never mix', () => {
    const soraniInKurmanci = checkGameContent('sentence', 'kmr', { ku: 'من دەچمە ماڵەوە', meanings: en('I am going home.') });
    expect(soraniInKurmanci.ok).toBe(false);
    if (!soraniInKurmanci.ok) expect(soraniInKurmanci.issues[0]!.path).toBe('ku');
    expect(checkGameContent('sentence', 'ckb', { ku: 'من دەچمە ماڵەوە', meanings: en('I am going home.') }).ok).toBe(true);
    expect(checkGameContent('sentence', 'ckb', { ku: 'Ez diçim malê', meanings: en('I am going home.') }).ok).toBe(false);
  });

  it('needs English for every meaning, and refuses an unknown language or field', () => {
    expect(checkGameContent('word_category', 'kmr', { slug: 'animals', ku: 'Heywan', meanings: { de: 'Tiere' } }).ok).toBe(false);
    expect(checkGameContent('word_category', 'kmr', { slug: 'animals', ku: 'Heywan', meanings: { en: 'Animals', xx: 'no' } }).ok).toBe(false);
    expect(checkGameContent('word_category', 'kmr', { slug: 'animals', ku: 'Heywan', meanings: { en: 'Animals' }, extra: 1 }).ok).toBe(false);
    expect(checkGameContent('word_category', 'kmr', { slug: 'animals', ku: 'Heywan', meanings: { en: 'Animals', de: 'Tiere' } }).ok).toBe(true);
  });

  it('checks a passage’s hidden words are in its text', () => {
    const base = { text: 'Rovî çû gund. Wî mirîşkek dît.', hidden: [{ term: 'gund', meanings: en('village') }, { term: 'mirîşkek', meanings: en('a hen') }] };
    expect(checkGameContent('passage', 'kmr', base).ok).toBe(true);
    const off = { ...base, hidden: [...base.hidden, { term: 'çiya', meanings: en('mountain') }] };
    const res = checkGameContent('passage', 'kmr', off);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues[0]!.path).toBe('hidden.2.term');
  });

  it('gives a passage’s translation as much room as the passage itself', () => {
    const hidden = [{ term: 'gund', meanings: en('village') }, { term: 'mirîşkek', meanings: en('a hen') }];
    const long = (n: number) => checkGameContent('passage', 'kmr', { text: 'Rovî çû gund. Wî mirîşkek dît.', hidden, translation: { fr: 'a'.repeat(n) } }).ok;
    expect(long(2400)).toBe(true);
    expect(long(2401)).toBe(false);
  });

  it('checks a case file’s ids hang together', () => {
    const evidence = (id: string) => ({ id, kind: 'statement', ku: 'Ez li malê bûm.', meanings: en('I was at home.') });
    const good = {
      title: en('The missing key'),
      intro: en('Someone took the key.'),
      suspects: [
        { id: 'hamo', name: 'Hamo', about: en('the neighbour') },
        { id: 'xezo', name: 'Xezo', about: en('the cousin') },
      ],
      evidence: [evidence('e1'), evidence('e2'), evidence('e3')],
      steps: [{ prompt: en('Who was at home?'), options: [en('Hamo'), en('Xezo')], correctIndex: 0, evidence: ['e1'] }],
      culprit: 'xezo',
      solution: en('Xezo was not at home.'),
    };
    expect(checkGameContent('case_file', 'kmr', good).ok).toBe(true);
    expect(checkGameContent('case_file', 'kmr', { ...good, culprit: 'nobody' }).ok).toBe(false);
    expect(checkGameContent('case_file', 'kmr', { ...good, steps: [{ ...good.steps[0], evidence: ['e9'] }] }).ok).toBe(false);
  });

  it('knows no kind written for a game that is no longer part of Hevalo', () => {
    for (const kind of ['taboo_card', 'bluff_card', 'building_name', 'scenario']) expect(GAME_CONTENT_KINDS).not.toContain(kind);
  });

  it('lists every Kurdish text of a row with its path', () => {
    const res = checkGameContent('word_card', 'kmr', {
      word: 'pisîk',
      meanings: en('cat'),
      category: 'animals',
      hint: { ku: 'heywan', meanings: en('animal') },
      forms: ['pisîkan'],
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(kurdishTexts('word_card', res.payload).map((t) => t.path)).toEqual(['word', 'hint.ku', 'forms.0']);
    if (res.ok) expect(contentHeadline('word_card', res.payload)).toBe('pisîk');
  });

  it('reviews a word card’s twin and a riddle’s near words with the rest of its Kurdish, in the row’s own script', () => {
    const card = { word: 'pisîk', meanings: en('cat'), category: 'animals', hint: { ku: 'ajal', meanings: en('animal') }, twin: 'kûçik' };
    const res = checkGameContent('word_card', 'kmr', card);
    expect(res.ok).toBe(true);
    if (res.ok) expect(kurdishTexts('word_card', res.payload).map((t) => t.path)).toEqual(['word', 'hint.ku', 'twin']);
    expect(checkGameContent('word_card', 'kmr', { ...card, twin: 'سەگ' }).ok).toBe(false);
    const riddle = {
      slug: 'kmr-roj',
      difficulty: 'easy',
      category: 'nature',
      tradition: 'new',
      question: 'Çi ye ku sibê tê û êvarê diçe?',
      hints: ['Ew li asman e.'],
      answer: 'Roj',
      accepted: ['roj', 'tav'],
      near: ['heyv', 'stêrk'],
      explanation: 'Roj sibê hiltê û êvarê ava dibe.',
    };
    const lore = checkGameContent('riddle', 'kmr', riddle);
    expect(lore.ok).toBe(true);
    if (lore.ok) expect(kurdishTexts('riddle', lore.payload).map((t) => t.path)).toContain('near.1');
    expect(checkGameContent('riddle', 'kmr', { ...riddle, near: ['مانگ'] }).ok).toBe(false);
    // a riddle written before near words existed is stored as it was
    const before = Object.fromEntries(Object.entries(riddle).filter(([k]) => k !== 'near'));
    expect(checkGameContent('riddle', 'kmr', before).ok).toBe(true);
  });
});

describe('sameWords and meaningIn', () => {
  it('compares words in any order, punctuation aside', () => {
    expect(sameWords('Ez diçim malê.', 'malê ez diçim', 'kmr')).toBe(true);
    expect(sameWords('Ez diçim malê.', 'Ez diçim mal', 'kmr')).toBe(false);
  });

  it('falls back to English, and says nothing when there is nothing', () => {
    expect(meaningIn({ en: 'cat', de: 'Katze' }, 'de')).toBe('Katze');
    expect(meaningIn({ en: 'cat' }, 'tr')).toBe('cat');
    expect(meaningIn(null, 'en')).toBeNull();
  });

  it('shows a meaning in the app’s language, then in the one the learner reads lessons in, then in English', () => {
    const cat = { en: 'cat', de: 'Katze', ckb: 'پشیلە' };
    expect(meaningShown(cat, ['de', 'tr'])).toBe('Katze');
    expect(meaningShown(cat, ['ku', 'de'])).toBe('Katze');
    expect(meaningShown(cat, ['ku'])).toBe('cat');
    expect(meaningShown(null, ['de'])).toBeNull();
  });

  it('sets a meaning that runs the other way apart, so its full stop stays at its own end', () => {
    expect(meaningShown({ en: 'We are home.' }, ['fa'])).toBe('\u2068We are home.\u2069');
    expect(meaningShown({ en: 'We are home.', fa: 'ما خانه‌ایم.' }, ['fa'])).toBe('ما خانه‌ایم.');
    expect(meaningShown({ en: 'We are home.', ar: 'نحن في البيت.' }, ['ku', 'ar'])).toBe('\u2068نحن في البيت.\u2069');
  });

  it('shows a whole round in the first of the reader’s languages that is not the Kurdish being played', () => {
    expect(roundLocale(['ku', 'de'], 'kmr')).toBe('de');
    expect(roundLocale(['ku', 'de'], 'ckb')).toBe('ku');
    expect(roundLocale(['ckb'], 'ckb')).toBe('en');
  });
});
