/**
 * Guards the road's translation catalogues in CI: every catalogue there is passes the check, so a gap fails the build.
 * The course's check itself is proved on a small unit and catalogue that pass, then fail in the one way each change should.
 */
import { describe, expect, it } from 'vitest';
import { formatProblem } from './road-check.js';
import { parseLessonCatalogue } from './lesson-i18n.js';
import { checkRoadCatalogue, checkRoadCatalogues, grammarExamples, isKurdishExample, sharedMeanings } from './road-i18n-check.js';

describe('the road’s catalogues', () => {
  it('each translate every learner-facing text, answer and word form, with no choice doubled and no example lost', () => {
    expect(checkRoadCatalogues().map(formatProblem)).toEqual([]);
  });
});

const unit = {
  course: { slug: 'kurmanji-road', dialect: 'kurmanji', titleKu: 'Rêya Kurmancî', titleEn: 'The Kurmanji Path' },
  units: [
    {
      position: 1,
      titleKu: 'Silav',
      titleEn: 'Hello',
      skills: [
        {
          position: 1,
          titleKu: 'Silav!',
          titleEn: 'Hello!',
          grammarMd: '**Ez sêvê dixwim.** I’m eating the apple: *sêv* takes **-ê**.',
          lessons: [
            {
              key: 'u01s1l1',
              position: 1,
              titleKu: 'Silav!',
              titleEn: 'Hello!',
              exercises: [
                { position: 1, type: 'multiple_choice', payload: { ask: 'meaning', say: 'Sêv', prompt: 'Sêv', options: ['apple', 'pear'], correctIndex: 0 } },
                { position: 2, type: 'translate', payload: { ask: 'to-english', say: 'Ez sêvê dixwim.', prompt: 'Ez sêvê dixwim.', accepted: ['I’m eating the apple.'] } },
                { position: 3, type: 'match_pairs', payload: { pairs: [{ left: 'sêv', right: 'apple' }, { left: 'hirmî', right: 'pear' }] } },
                { position: 4, type: 'speaking', payload: { ask: 'repeat', prompt: 'Sêv', reference: 'Sêv' } },
              ],
            },
          ],
        },
      ],
    },
  ],
};

const full = {
  locale: 'de',
  strings: {
    'The Kurmanji Path': 'Der Kurmancî-Weg',
    Hello: 'Hallo',
    'Hello!': 'Hallo!',
    '**Ez sêvê dixwim.** I’m eating the apple: *sêv* takes **-ê**.': '**Ez sêvê dixwim.** Ich esse den Apfel: *sêv* bekommt **-ê**.',
    apple: 'Apfel',
    pear: 'Birne',
  },
  answers: { 'I’m eating the apple.': ['Ich esse den Apfel.'] },
  glossary: { sêv: ['Apfel'], hirmî: ['Birne'] },
};

const check = (catalogue: unknown): string[] => checkRoadCatalogue(parseLessonCatalogue(catalogue), new Map([[1, unit]]), ['sêv', 'hirmî']).map(formatProblem);

describe('checkRoadCatalogue', () => {
  it('passes a catalogue with everything translated', () => {
    expect(check(full)).toEqual([]);
  });

  it('names a text with no translation once, where it is first read, and an empty one too', () => {
    const strings = Object.fromEntries(Object.entries(full.strings).filter(([en]) => en !== 'pear'));
    expect(check({ ...full, strings })).toEqual(['u01s1l1 #1 payload.options[1]: de: no translation of “pear”']);
    expect(check({ ...full, strings: { ...full.strings, Hello: ' ' } })).toEqual(['unit 1 units[0].titleEn: de: no translation of “Hello”']);
  });

  it('names a to-English item with no answers, and a word form with no meaning', () => {
    expect(check({ ...full, answers: {} })).toEqual(['u01s1l1 #2 payload.accepted: de: no answers for the meaning “I’m eating the apple.”']);
    expect(check({ ...full, glossary: { sêv: ['Apfel'] } })).toEqual(['glossary hirmî: de: no meaning for the word form “hirmî”']);
  });

  it('names choices one translation makes the same', () => {
    expect(check({ ...full, strings: { ...full.strings, pear: 'apfel' } })).toEqual([
      'u01s1l1 #1 payload.options[1]: de: “apfel” is the same choice as payload.options[0] once translated: the learner cannot tell them apart',
      'u01s1l1 #3 payload.pairs[1].right: de: “apfel” is the same choice as payload.pairs[0].right once translated: the learner cannot tell them apart',
    ]);
  });

  it('names a grammar note whose translation drops a Kurdish example', () => {
    const md = '**Ez sêvê dixwim.** I’m eating the apple: *sêv* takes **-ê**.';
    expect(check({ ...full, strings: { ...full.strings, [md]: '**Ich esse den Apfel.** *Sêv* bekommt **-ê**.' } })).toEqual([
      'unit 1 units[0].skills[0].grammarMd: de: the grammar note’s translation drops the Kurdish example “Ez sêvê dixwim.”',
      'unit 1 units[0].skills[0].grammarMd: de: the grammar note’s translation drops the Kurdish example “sêv”',
    ]);
  });

  it('reads a note’s examples from its bold and italics', () => {
    expect(grammarExamples('**Ez baş im.** I am well. *Sêv* → **Ez sêvê dixwim.** 2 * 3')).toEqual(['Ez baş im.', 'Sêv', 'Ez sêvê dixwim.']);
  });

  it('tells a Kurdish example from English stress in a note', () => {
    const forms = new Set(['min', 'te', 'xwar']);
    expect(isKurdishExample('min, te, wî', forms)).toBe(true);
    expect(isKurdishExample('-ê', forms)).toBe(true);
    expect(isKurdishExample('min sêvek xwar', forms)).toBe(true);
    expect(isKurdishExample('thing done', forms)).toBe(false);
  });
});

describe('a tip told by the characters', () => {
  const TIP = '**Hevalo:** “Am” is an ending.\n\n- **Ez sêv==ê== dixwim.** I’m eating the apple.\n\n**Xezo:** Easy!';
  const tipUnit = structuredClone(unit);
  tipUnit.units[0]!.skills[0]!.grammarMd = TIP;
  const strings = Object.fromEntries(Object.entries(full.strings).filter(([en]) => !en.startsWith('**Ez')));
  const checkTip = (de: string): string[] =>
    checkRoadCatalogue(parseLessonCatalogue({ ...full, strings: { ...strings, [TIP]: de } }), new Map([[1, tipUnit]]), ['sêv', 'hirmî']).map(formatProblem);

  it('passes a translation that keeps the same speakers over the same Kurdish', () => {
    expect(checkTip('**Hevalo:** „Bin“ ist eine Endung.\n\n- **Ez sêv==ê== dixwim.** Ich esse den Apfel.\n\n**Xezo:** Leicht!')).toEqual([]);
  });

  it('fails one that changes who speaks, moves the mark, or is no longer cards', () => {
    const at = 'unit 1 units[0].skills[0].grammarMd: de: ';
    expect(checkTip('**Hamo:** „Bin“ ist eine Endung.\n\n- **Ez sêv==ê== dixwim.** Ich esse den Apfel.\n\n**Xezo:** Leicht!')).toEqual([
      `${at}the tip’s translation changes who says a card or the Kurdish under it`,
    ]);
    expect(checkTip('**Hevalo:** „Bin“ ist eine Endung.\n\n- **Ez ==sêvê== dixwim.** Ich esse den Apfel.\n\n**Xezo:** Leicht!')).toEqual([
      `${at}the grammar note’s translation drops the Kurdish example “Ez sêv==ê== dixwim.”`,
      `${at}the tip’s translation changes who says a card or the Kurdish under it`,
    ]);
    expect(checkTip('**Hevalo:** „Bin“ ist eine Endung: **Ez sêv==ê== dixwim.**\n\n**Xezo:** Leicht!')).toEqual([
      `${at}the tip’s translation changes who says a card or the Kurdish under it`,
    ]);
    expect(checkTip('Hevalo sagt: **Ez sêv==ê== dixwim.** **Hevalo:** **Xezo:**')).toEqual([`${at}the tip’s translation is no longer the characters’ cards`]);
  });
});

describe('sharedMeanings', () => {
  const withPairs = (pairs: Array<{ left: string; right: string }>): Map<number, unknown> =>
    new Map([[3, { units: [{ skills: [{ lessons: [{ key: 'u03s1l1', exercises: [{ position: 2, type: 'match_pairs', payload: { pairs } }] }] }] }] }]]);

  it('names one meaning given to two Kurdish words, which every other language would show wrong for one of them', () => {
    const found = sharedMeanings(withPairs([{ left: 'kanî', right: 'spring' }, { left: 'bihar', right: 'spring' }]));
    expect(found.map(formatProblem)).toEqual(['u03s1l1 #2 payload.pairs[1].right: “spring” is the meaning of both “kanî” and “bihar”: say each apart']);
  });

  it('lets synonyms share a meaning, and a word come back', () => {
    expect(sharedMeanings(withPairs([{ left: 'evîn', right: 'love' }, { left: 'hezkirin', right: 'love' }, { left: 'Sêv', right: 'apple' }, { left: 'sêv', right: 'apple' }]))).toEqual([]);
  });
});
