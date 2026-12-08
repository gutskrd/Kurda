import { describe, expect, it } from 'vitest';
import { findUntypeable, scriptDialect, typingDialectOf } from './typing.js';
import {
  RACE_TEXT_BANDS,
  raceLengthOf,
  raceReady,
  raceSentences,
  raceTextSource,
  raceTextsFrom,
  type RaceLessonUnit,
  type RaceTextInputs,
} from './race-texts.js';

const KMR_STORY = [
  '# Pênûsa Şîn',
  'Îro Rojîn cara yekem diçe dibistana nû. Ew deh salî ye. Rojîn li wir kesî nas nake û hinekî şerm dike.',
  'Mamoste dibêje: "Zarokno, defterên xwe vekin û navê xwe binivîsin." Rojîn li pênûsa xwe digere.',
  'Lê pênûsa wê li malê maye! Rûyê Rojînê sor dibe. Keçeke li kêleka wê rûniştiye û bi ken lê dinêre.',
  'Keçik pênûseke şîn dide Rojînê û dibêje:',
  '"Ev ji te re be. Navê min Berfîn e. Tu jî dikarî bibî hevala min."',
  'Rojîn kêfxweş dibe. Ew navê xwe bi pênûsa şîn dinivîse. Piştî dersê her du keçik bi hev re diçin baxçeyê dibistanê.',
  'Êvarê Rojîn ji diya xwe re qala Berfînê dike. Diya wê dibêje: "Hevalekî baş ji gencîneyekê çêtir e."',
].join('\n\n');

const CKB_STORY = [
  'ئەمڕۆ ڕۆژین یەکەم ڕۆژیەتی لە قوتابخانە نوێیەکە. تەمەنی دە ساڵە. ڕۆژین کەس ناناسێت و کەمێک شەرم دەکات.',
  'مامۆستا دەڵێت: «منداڵینە، دەفتەرەکانتان بکەنەوە و ناوی خۆتان بنووسن.» ڕۆژین بەدوای پێنووسەکەیدا دەگەڕێت.',
  'بەڵام پێنووسەکەی لە ماڵەوە ماوە! ڕووی ڕۆژین سوور دەبێت. کچێک لە تەنیشتیەوە دانیشتووە و بە زەردەخەنەوە سەیری دەکات.',
].join('\n\n');

const UNITS: RaceLessonUnit[] = [
  {
    position: 1,
    titleKu: 'Silav',
    titleEn: 'Hello',
    skills: [
      {
        position: 1,
        titleKu: 'Silav û xatir',
        titleEn: 'Greetings',
        lessons: [
          {
            key: 'u01-l1',
            titleKu: 'Silav',
            titleEn: 'Hello',
            exercises: [
              { type: 'translate', payload: { ask: 'to-kurdish', prompt: 'How are you?', accepted: ['Tu çawa yî?'] } },
              { type: 'speaking', payload: { reference: 'Ez Hamo me. Tu çawa yî?' } },
              { type: 'speaking', payload: { reference: 'Ez baş im, spas.' } },
              { type: 'listening', payload: { accepted: ['Navê te çi ye?'] } },
              { type: 'speaking', payload: { reference: 'Navê min Rojîn e.' } },
              { type: 'speaking', payload: { reference: 'Ez ji Amedê me.' } },
              {
                type: 'conversation',
                payload: {
                  id: 'conv-hello',
                  title: 'Tu çawa yî?',
                  lines: [
                    { text: 'Silav, Hevalo!', en: 'Hello, Hevalo!' },
                    { text: 'Silav! Tu çawa yî?', en: 'Hello! How are you?' },
                    { text: 'Ez baş im, spas.', en: 'I am fine, thanks.' },
                  ],
                },
              },
            ],
          },
        ],
      },
    ],
  },
];

const SORANI_STRINGS: Record<string, string> = {
  'How are you?': 'تۆ چۆنیت؟',
  'Hello, Hevalo!': 'سڵاو، هەڤاڵۆ!',
  'Hello! How are you?': 'سڵاو! تۆ چۆنیت؟',
  'I am fine, thanks.': 'من باشم، سوپاس.',
  Greetings: 'سڵاو و ماڵئاوایی',
};

const INPUTS: RaceTextInputs = {
  stories: [
    { slug: 'kmr-qelema-sin', dialect: 'kurmanci', title: 'Pênûsa Şîn', body: KMR_STORY },
    { slug: 'ckb-penusi-sin', dialect: 'sorani', title: 'پێنووسی شین', body: CKB_STORY },
  ],
  units: UNITS,
  sorani: SORANI_STRINGS,
  proverbs: [
    {
      slug: 'dilop',
      dialect: 'kmr',
      text: 'Av dilop dilop dibe gol.',
      exampleKu: 'Rojîn her roj peyvek nû hîn dibe. Diya wê dibêje: "Av dilop dilop dibe gol."',
      translations: { ckb: { translation: 'دڵۆپ دڵۆپ دەبێتە گۆم.' } },
    },
  ],
  riddles: [{ slug: 'hiv', dialect: 'kmr', question: 'Ew çi ye ku şev tê û roj diçe?', translations: { ckb: { question: 'ئەوە چییە شەو دێت و ڕۆژ دەڕوات؟' } } }],
};

describe('race sentences', () => {
  it('cuts at a sentence’s end, and keeps a quotation whole', () => {
    expect(raceSentences('Ew deh salî ye. Rojîn şerm dike!')).toEqual(['Ew deh salî ye.', 'Rojîn şerm dike!']);
    expect(raceSentences('Diya wê dibêje: "Ev baş e. Ew jî baş e." Rojîn dikene.')).toEqual([
      'Diya wê dibêje: "Ev baş e. Ew jî baş e."',
      'Rojîn dikene.',
    ]);
    expect(raceSentences('مامۆستا دەڵێت: «باشە. بنووسن.» ڕۆژین دەنووسێت.')).toEqual(['مامۆستا دەڵێت: «باشە. بنووسن.»', 'ڕۆژین دەنووسێت.']);
  });

  it('carries on past a full stop when the next word is in lower case or a dash', () => {
    expect(raceSentences('"Silav!" dibêje Hamo. Ew dikene.')).toEqual(['"Silav!" dibêje Hamo.', 'Ew dikene.']);
    expect(raceSentences('Ew hat. - Belê, got Rojîn.')).toEqual(['Ew hat. - Belê, got Rojîn.']);
  });

  it('cuts a Soranî paragraph at its question marks', () => {
    expect(raceSentences('تۆ چۆنیت؟ من باشم.')).toEqual(['تۆ چۆنیت؟', 'من باشم.']);
  });
});

describe('race readiness', () => {
  it('hands back a text in the form the race compares', () => {
    expect(raceReady('Rojîn got: “Silav, Berfîn!” û keniya.', 'kurmanci')).toBe('Rojîn got: "Silav, Berfîn!" û keniya.');
  });

  it('refuses markup, a mixed script, the wrong variety and a quote left open', () => {
    expect(raceReady('Ev **pir** baş e, ji kerema xwe binivîse.', 'kurmanci')).toBeNull();
    expect(raceReady('Binêre li https://hevalo.app û bixwîne.', 'kurmanci')).toBeNull();
    expect(raceReady('Navê wê سڵاو e, ji kerema xwe.', 'kurmanci')).toBeNull();
    expect(raceReady('Ew deh salî ye û şerm dike.', 'sorani')).toBeNull();
    expect(raceReady('Ew got: "Silav, ez hatim û ez diçim.', 'kurmanci')).toBeNull();
    expect(raceReady('Kurt e.', 'kurmanci')).toBeNull();
  });
});

describe('race texts from the content', () => {
  const texts = raceTextsFrom(INPUTS);

  it('draws texts from stories, lessons, proverbs and riddles in both varieties', () => {
    const kinds = (language: string) => new Set(texts.filter((t) => t.language === language).map((t) => t.source));
    expect(kinds('kmr')).toEqual(new Set(['story', 'lesson', 'proverb', 'riddle']));
    expect(kinds('ckb')).toEqual(new Set(['story', 'lesson', 'proverb', 'riddle']));
  });

  it('gives every text a body that can be raced in its variety, at its length', () => {
    for (const t of texts) {
      const dialect = typingDialectOf(t.language);
      expect(raceReady(t.body, dialect), t.key).toBe(t.body);
      expect(scriptDialect(t.body), t.key).toBe(dialect);
      expect(findUntypeable(t.body, dialect), t.key).toEqual([]);
      expect(t.body.length, t.key).toBeGreaterThanOrEqual(20);
      expect(t.body.length, t.key).toBeLessThanOrEqual(RACE_TEXT_BANDS[t.difficulty].max);
      expect(t.difficulty, t.key).toBe(raceLengthOf(t.body));
    }
  });

  it('cuts a story’s passages at sentence ends, in its own words and order', () => {
    const passages = texts.filter((t) => t.key.startsWith('story:kmr-qelema-sin:kmr:'));
    expect(passages.length).toBeGreaterThan(3);
    const flat = KMR_STORY.replace(/^#.*$/m, '').replace(/\s+/g, ' ');
    for (const p of passages) {
      expect(flat, p.body).toContain(p.body);
      expect(p.body, p.key).toMatch(/[.!?"]$/);
      expect(p.title).toBe('Pênûsa Şîn');
    }
  });

  it('reads a line that ends in a colon with the words it introduces', () => {
    const said = texts.find((t) => t.body.includes('Keçik pênûseke şîn dide Rojînê û dibêje:'));
    expect(said?.body).toContain('dibêje: "Ev ji te re be.');
    expect(texts.some((t) => t.body.endsWith(':'))).toBe(false);
  });

  it('types a drill sentence once, however many lessons repeat it', () => {
    const lesson = texts.filter((t) => t.key.startsWith('lesson:u01s1:kmr:')).map((t) => t.body).join(' ');
    expect(lesson.match(/Tu çawa yî\?/g)).toHaveLength(1);
    expect(lesson).toContain('Ez Hamo me.');
  });

  it('gives a dialogue in Soranî only with every line in Soranî', () => {
    const ckb = texts.find((t) => t.key.startsWith('lesson:conv-hello:ckb:'));
    expect(ckb?.body).toBe('سڵاو، هەڤاڵۆ! سڵاو! تۆ چۆنیت؟ من باشم، سوپاس.');
    expect(raceTextsFrom({ ...INPUTS, sorani: { ...SORANI_STRINGS, 'I am fine, thanks.': '' } }).some((t) => t.key.startsWith('lesson:conv-hello:ckb:'))).toBe(false);
  });

  it('titles a proverb by what it is, and its example by the proverb', () => {
    expect(texts.find((t) => t.key.startsWith('proverb:dilop:kmr:') && t.body === 'Av dilop dilop dibe gol.')?.title).toBe('Gotinên pêşiyan');
    expect(texts.find((t) => t.key.startsWith('proverb:dilop:kmr:example:'))?.title).toBe('Av dilop dilop dibe gol.');
    expect(texts.find((t) => t.key.startsWith('proverb:dilop:ckb:'))?.title).toBe('پەندی پێشینان');
    expect(texts.find((t) => t.key.startsWith('riddle:hiv:ckb:'))?.title).toBe('مەتەڵ');
  });

  it('keeps no two texts with one key, nor two alike in one variety and length', () => {
    expect(new Set(texts.map((t) => t.key)).size).toBe(texts.length);
    const twice = raceTextsFrom({ ...INPUTS, stories: [...INPUTS.stories, { ...INPUTS.stories[0]!, slug: 'kmr-qelema-sin-copy' }] });
    expect(twice.filter((t) => t.key.startsWith('story:kmr-qelema-sin-copy:'))).toEqual([]);
  });

  it('gives the same texts and keys every time, and a new key only to changed words', () => {
    expect(raceTextsFrom(INPUTS)).toEqual(texts);
    const edited = raceTextsFrom({ ...INPUTS, riddles: [{ ...INPUTS.riddles[0]!, question: 'Ew çi ye ku şev tê û sibê diçe?' }] });
    const before = texts.find((t) => t.key.startsWith('riddle:hiv:kmr:'))!;
    const after = edited.find((t) => t.key.startsWith('riddle:hiv:kmr:'))!;
    expect(after.key).not.toBe(before.key);
    expect(edited.find((t) => t.key.startsWith('riddle:hiv:ckb:'))!.key).toBe(texts.find((t) => t.key.startsWith('riddle:hiv:ckb:'))!.key);
  });

  it('reads a text’s source off its key, and none off an admin’s text', () => {
    expect(raceTextSource('story:kmr-qelema-sin:kmr:b3b910f5')).toBe('story');
    expect(raceTextSource('riddle:hiv:ckb:00ff00ff')).toBe('riddle');
    expect(raceTextSource(null)).toBeNull();
    expect(raceTextSource('poem:x')).toBeNull();
  });
});
