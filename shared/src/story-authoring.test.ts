import { describe, expect, it } from 'vitest';
import {
  isStorySlug,
  storySlugFor,
  validateStory,
  type StoryInput,
  type StoryQuestionInput,
  type StoryValidation,
} from './story-authoring.js';
import { countStoryWords, storyLengthFor } from './stories.js';

// a short Kurmancî story (82 words, three paragraphs) with a complete bank:
// nothing in it is wrong, so each test below breaks exactly one thing
const BODY = [
  'Rojîn deh salî ye. Ew li gundekî biçûk dijî. Bavê wê cotkar e û diya wê mamoste ye. Her sibê Rojîn bi birayê xwe re diçe dibistanê.',
  'Rojekê mamosteya wan dibêje: Sibê em ê herin çiyê. Zarok gelek kêfxweş dibin. Rojîn şevê xewa wê nayê, ji ber ku ew li ser rêwîtiyê difikire.',
  'Li çiyê ew kulîlkên sor dibînin. Rojîn çend kulîlkan ji diya xwe re berhev dike. Êvarê ew westiyayî lê dilxweş vedigere malê, û diya wê kulîlkan dixe nav avê.',
].join('\n\n');

function question(over: Partial<StoryQuestionInput> = {}): StoryQuestionInput {
  return {
    kind: 'detail',
    prompt: 'Rojîn çend salî ye?',
    promptEn: 'How old is Rojîn?',
    options: ['Heşt salî', 'Deh salî', 'Diwanzdeh salî'],
    correctIndex: 1,
    explanation: 'Çîrok dibêje: “Rojîn deh salî ye.”',
    explanationEn: 'The story says: “Rojîn is ten years old.”',
    evidenceParagraph: 0,
    evidenceSentence: 0,
    ...over,
  };
}

function story(over: Partial<StoryInput> = {}): StoryInput {
  return {
    dialect: 'kurmanci',
    level: 1,
    title: 'Kulîlkên Sor',
    summary: 'Rojîn bi dibistanê re diçe çiyê.',
    body: BODY,
    category: 'folktale',
    tradition: 'original',
    author: null,
    source: null,
    sourceUrl: null,
    attributionNote: null,
    translations: {},
    cover: null,
    readingMinutes: null,
    glossary: [
      { term: 'cotkar', meanings: { en: 'farmer' } },
      { term: 'kulîlkên sor', meanings: { en: 'red flowers', de: 'rote Blumen' } },
    ],
    questions: [
      question(),
      question({ prompt: 'Bavê Rojînê çi kar dike?', promptEn: 'What does her father do?', options: ['Mamoste ye', 'Cotkar e', 'Bazirgan e'], correctIndex: 1, evidenceSentence: 2 }),
      question({ prompt: 'Mamoste dibêje ew ê herin ku?', promptEn: 'Where will they go?', options: ['Çiyê', 'Bajêr', 'Behrê'], correctIndex: 0, evidenceParagraph: 1, evidenceSentence: 1 }),
      question({ kind: 'vocabulary', prompt: '“Kêfxweş” tê çi wateyê?', promptEn: 'What does “kêfxweş” mean?', options: ['xemgîn', 'dilşad', 'westiyayî'], correctIndex: 1, evidenceParagraph: 1, evidenceSentence: 2 }),
      question({ kind: 'sequence', prompt: 'Rojîn piştî çiyê çi dike?', promptEn: 'What does Rojîn do after the mountain?', options: ['Diçe dibistanê', 'Vedigere malê', 'Radizê'], correctIndex: 1, evidenceParagraph: 2, evidenceSentence: 2 }),
      question({ kind: 'gist', prompt: 'Çîrok li ser çi ye?', promptEn: 'What is the story about?', options: ['Rojeke li çiyê', 'Rojeke li bajêr', 'Rojeke li malê'], correctIndex: 0, evidenceParagraph: null, evidenceSentence: null }),
    ],
    ...over,
  };
}

const codes = (problems: StoryValidation['errors']): string[] => problems.map((p) => p.code);

describe('validateStory', () => {
  it('passes a whole story, at either stage, with nothing to say', () => {
    expect(storyLengthFor('kurmanci', countStoryWords(BODY))).toBe('short');
    expect(validateStory(story())).toEqual({ errors: [], warnings: [] });
    expect(validateStory(story(), 'draft')).toEqual({ errors: [], warnings: [] });
  });

  it('lets a draft be unfinished, and nothing unfinished be submitted or published', () => {
    // no text yet
    const empty = story({ body: '', glossary: [], questions: [] });
    expect(codes(validateStory(empty, 'draft').errors)).toEqual([]);
    expect(codes(validateStory(empty, 'draft').warnings)).toContain('BODY_EMPTY');
    expect(codes(validateStory(empty, 'publish').errors)).toContain('BODY_EMPTY');

    // a text between two lengths (137 words: 17 past short, 13 short of medium), named by the nearest
    const between = story({ body: `${BODY}\n\n${BODY.split('\n\n')[2]} ${BODY.split('\n\n')[1]}` });
    const words = countStoryWords(between.body);
    expect(storyLengthFor('kurmanci', words)).toBeNull();
    const draft = validateStory(between, 'draft');
    expect(codes(draft.errors)).toEqual([]);
    expect(draft.warnings.find((w) => w.code === 'WORD_COUNT_OUTSIDE_BANDS')?.message).toBe(
      `${words} words is between the lengths: the nearest is medium (150–250 words)`,
    );
    expect(codes(validateStory(between, 'publish').errors)).toEqual(['WORD_COUNT_OUTSIDE_BANDS']);
    // below the shortest and past the longest say so
    const message = (body: string): string | undefined =>
      validateStory(story({ body }), 'draft').warnings.find((w) => w.code === 'WORD_COUNT_OUTSIDE_BANDS')?.message;
    expect(message('Rojîn deh salî ye.')).toBe('4 words is too few: the shortest length is short (60–120 words)');
    // past the longest length that is not a saga, the nearest is still named
    expect(message(Array.from({ length: 6 }, () => BODY).join('\n\n'))).toBe(
      '492 words is between the lengths: the nearest is long (300–450 words)',
    );
    expect(message(Array.from({ length: 20 }, () => BODY).join('\n\n'))).toBe(
      '1640 words is too many: the longest length is saga (600–1600 words)',
    );

    // too few questions for a short story
    const few = story({ questions: story().questions.slice(0, 5) });
    expect(codes(validateStory(few, 'draft').warnings)).toContain('BANK_TOO_SMALL');
    expect(codes(validateStory(few, 'draft').errors)).toEqual([]);
    expect(codes(validateStory(few, 'publish').errors)).toEqual(['BANK_TOO_SMALL']);
  });

  it('refuses what is wrong at any stage, even in a draft', () => {
    const broken = story({ title: ' ', questions: [question({ options: ['Erê'] })] });
    for (const stage of ['draft', 'publish'] as const) {
      const { errors } = validateStory(broken, stage);
      expect(codes(errors)).toEqual(expect.arrayContaining(['TITLE_EMPTY', 'OPTIONS_COUNT', 'CORRECT_INDEX']));
    }
  });

  it('checks the limits of the title, summary and text', () => {
    expect(codes(validateStory(story({ title: 'x'.repeat(121) })).errors)).toEqual(['TITLE_TOO_LONG']);
    expect(codes(validateStory(story({ summary: 'x'.repeat(301) })).errors)).toEqual(['SUMMARY_TOO_LONG']);
    expect(codes(validateStory(story({ summary: null })).errors)).toEqual([]);
    expect(codes(validateStory(story({ body: `${BODY} ${'a'.repeat(16_000)}` })).errors)).toContain('BODY_TOO_LONG');
    expect(codes(validateStory(story({ level: 6 })).errors)).toEqual(['LEVEL']);
    expect(codes(validateStory(story({ level: 5 })).errors)).toEqual([]);
    expect(codes(validateStory(story({ dialect: 'zazaki' as never })).errors)).toEqual(['DIALECT']);
  });

  describe('sentences', () => {
    const withSentence = (sentence: string): StoryInput => story({ body: `${BODY} ${sentence}` });
    const long = (n: number): string => `${'Rojîn '.repeat(Math.ceil(n / 6)).slice(0, n - 1).trim()}.`;

    it('warns about one too long for a 15-second recording and refuses one no recording can hold', () => {
      const soft = validateStory(withSentence(long(200)), 'draft');
      expect(codes(soft.warnings)).toContain('SENTENCE_LONG');
      expect(codes(soft.errors)).toEqual([]);
      const hard = validateStory(withSentence(long(320)), 'draft');
      expect(hard.errors.map((e) => [e.code, e.path])).toContainEqual(['SENTENCE_TOO_LONG', 'body.paragraphs[2]']);
    });

    it('warns about abbreviations and numbered lists, which cut sentences in the wrong place', () => {
      const dr = validateStory(withSentence('Ew diçe cem Dr. Azad.'));
      expect(dr.warnings.find((w) => w.code === 'SENTENCE_ABBREVIATION')?.message).toContain('“dr.”');
      expect(codes(validateStory(withSentence('Nan, penîr, av û hwd.')).warnings)).toContain('SENTENCE_ABBREVIATION');
      expect(codes(validateStory(withSentence('Ev çîrok e.')).warnings)).not.toContain('SENTENCE_ABBREVIATION');

      expect(codes(validateStory(withSentence('1. Nan. 2. Av.')).warnings)).toContain('NUMBERED_LIST');
      const parenthesised = story({ body: `${BODY}\n\n1) Nan bikire û vegere malê.` });
      expect(codes(validateStory(parenthesised, 'draft').warnings)).toContain('NUMBERED_LIST');
      // a number inside a sentence is just a number
      expect(codes(validateStory(withSentence('Ew 3 sêvan dixwe.')).warnings)).not.toContain('NUMBERED_LIST');
    });
  });

  describe('glossary', () => {
    it('refuses a word the reader would never find — matched as the reader matches it', () => {
      const missing = story({ glossary: [{ term: 'pirtûk', meanings: { en: 'book' } }] });
      expect(missing.glossary.length).toBe(1);
      expect(validateStory(missing, 'draft').errors).toEqual([
        { code: 'GLOSS_NOT_IN_TEXT', path: 'glossary[0].term', message: expect.stringContaining('pirtûk') },
      ]);
      // only whole words: "kar" is inside "cotkar", not a word of its own
      expect(codes(validateStory(story({ glossary: [{ term: 'kar', meanings: { en: 'work' } }] })).errors)).toEqual([
        'GLOSS_NOT_IN_TEXT',
      ]);
      // case does not matter, as in the reader
      expect(codes(validateStory(story({ glossary: [{ term: 'COTKAR', meanings: { en: 'farmer' } }] })).errors)).toEqual([]);
    });

    it('finds a Soranî term typed with the Arabic yeh', () => {
      const sorani = story({
        dialect: 'sorani',
        body: 'ژیان لە گوندێکی بچووک دەژی. '.repeat(12).trim(),
        glossary: [{ term: 'گوندێكی', meanings: { en: 'a village' } }],
        questions: [],
      });
      expect(codes(validateStory(sorani, 'draft').errors)).toEqual([]);
    });

    it('refuses repeats, empty meanings, unknown languages and more than twenty words', () => {
      const repeat = story({
        glossary: [
          { term: 'cotkar', meanings: { en: 'farmer' } },
          { term: 'Cotkar ', meanings: { en: 'a farmer' } },
        ],
      });
      expect(codes(validateStory(repeat).errors)).toEqual(['GLOSS_DUPLICATE']);
      expect(codes(validateStory(story({ glossary: [{ term: 'cotkar', meanings: { en: ' ' } }] })).errors)).toEqual([
        'GLOSS_MEANING_EMPTY',
      ]);
      expect(
        codes(validateStory(story({ glossary: [{ term: 'cotkar', meanings: { en: 'farmer', xx: 'Bauer' } }] })).errors),
      ).toEqual(['GLOSS_LOCALE']);
      expect(
        codes(validateStory(story({ glossary: [{ term: 'cotkar', meanings: { en: 'f'.repeat(121) } }] })).errors),
      ).toEqual(['GLOSS_MEANING_TOO_LONG']);
      expect(codes(validateStory(story({ glossary: [{ term: '', meanings: { en: 'x' } }] })).errors)).toEqual(['GLOSS_TERM_EMPTY']);
      const many = Array.from({ length: 21 }, () => ({ term: 'cotkar', meanings: { en: 'farmer' } }));
      expect(codes(validateStory(story({ glossary: many })).errors)).toContain('GLOSSARY_TOO_MANY');
    });
  });

  describe('questions', () => {
    const withQuestion = (over: Partial<StoryQuestionInput>): StoryInput =>
      story({ questions: [...story().questions.slice(1), question(over)] });
    const errorsOf = (over: Partial<StoryQuestionInput>): string[] => codes(validateStory(withQuestion(over)).errors);
    const warningsOf = (over: Partial<StoryQuestionInput>): string[] => codes(validateStory(withQuestion(over)).warnings);

    it('needs a kind, a prompt, and 2 to 4 distinct options with the right one marked', () => {
      expect(errorsOf({ kind: 'trivia' })).toEqual(['QUESTION_KIND']);
      expect(errorsOf({ prompt: '' })).toEqual(['PROMPT_EMPTY']);
      expect(errorsOf({ prompt: 'x'.repeat(301) })).toEqual(['PROMPT_TOO_LONG']);
      expect(errorsOf({ promptEn: 'x'.repeat(301) })).toEqual(['PROMPT_EN_TOO_LONG']);
      expect(errorsOf({ options: ['a', 'b', 'c', 'd', 'e'] })).toEqual(['OPTIONS_COUNT']);
      expect(errorsOf({ options: ['Deh salî', ' deh  SALÎ '] })).toEqual(['OPTIONS_REPEAT']);
      expect(errorsOf({ options: ['Deh salî', ''] })).toEqual(['OPTION_EMPTY']);
      expect(errorsOf({ options: ['Deh salî', 'x'.repeat(161)] })).toContain('OPTION_TOO_LONG');
      expect(errorsOf({ correctIndex: 3 })).toEqual(['CORRECT_INDEX']);
      expect(errorsOf({ correctIndex: -1 })).toEqual(['CORRECT_INDEX']);
      // true / false is fine
      expect(errorsOf({ options: ['Erê', 'Na'], correctIndex: 0 })).toEqual([]);
    });

    it('keeps an explanation to one line', () => {
      expect(errorsOf({ explanation: 'x'.repeat(161) })).toEqual(['EXPLANATION_TOO_LONG']);
      expect(errorsOf({ explanationEn: 'x'.repeat(161) })).toEqual(['EXPLANATION_TOO_LONG']);
      expect(warningsOf({ explanation: 'x'.repeat(130) })).toEqual(['EXPLANATION_LONG']);
      expect(errorsOf({ explanation: null, explanationEn: null })).toEqual([]);
    });

    it('points its evidence at a paragraph and sentence the text has', () => {
      expect(errorsOf({ evidenceParagraph: 3, evidenceSentence: null })).toEqual(['EVIDENCE_PARAGRAPH']);
      expect(errorsOf({ evidenceParagraph: 0, evidenceSentence: 4 })).toEqual(['EVIDENCE_SENTENCE']);
      expect(errorsOf({ evidenceParagraph: null, evidenceSentence: 0 })).toEqual(['EVIDENCE_SENTENCE']);
      expect(errorsOf({ evidenceParagraph: 2, evidenceSentence: 2 })).toEqual([]);
      // a detail question with nothing to show at the reveal is allowed, and noted
      expect(warningsOf({ evidenceParagraph: null, evidenceSentence: null })).toEqual(['EVIDENCE_MISSING']);
    });

    it('notes a missing English prompt and an option that gives itself away', () => {
      expect(warningsOf({ promptEn: null })).toEqual(['PROMPT_EN_MISSING']);
      expect(warningsOf({ options: ['Deh', 'Heşt', 'Ew deh salî ye, wek ku çîrok dibêje'], correctIndex: 2 })).toEqual([
        'OPTION_MUCH_LONGER',
      ]);
      expect(warningsOf({ options: ['Erê', 'Na'], correctIndex: 0 })).toEqual([]);
    });

    it('notes a bank without a gist, with one kind everywhere, or with the answer always in one place', () => {
      const bank = story().questions;
      const noGist = story({ questions: bank.map((q) => (q.kind === 'gist' ? { ...q, kind: 'inference', evidenceParagraph: 2 } : q)) });
      expect(codes(validateStory(noGist).warnings)).toEqual(['NO_GIST']);

      const vocabulary = story({ questions: bank.map((q, i) => (i < 4 ? { ...q, kind: 'vocabulary' } : q)) });
      expect(validateStory(vocabulary).warnings).toEqual([
        { code: 'KIND_DOMINANT', path: 'questions', message: '4 of 6 questions are vocabulary questions; mix the kinds' },
      ]);

      const same = story({ questions: bank.map((q) => ({ ...q, options: ['A a', 'B b', 'C c'], correctIndex: 0 })) });
      expect(codes(validateStory(same).warnings)).toEqual(['ANSWER_SAME_POSITION']);
      // two questions is too few to call anything a pattern
      expect(codes(validateStory(story({ questions: same.questions.slice(0, 2) }), 'draft').warnings)).not.toContain(
        'ANSWER_SAME_POSITION',
      );
    });

    it('caps the bank', () => {
      const many = Array.from({ length: 31 }, (_, i) => question({ correctIndex: i % 3 }));
      expect(codes(validateStory(story({ questions: many })).errors)).toEqual(['BANK_TOO_LARGE']);
    });
  });
});

describe('the library fields', () => {
  it('needs a category to publish, and lets a draft wait for one', () => {
    const unfiled = story({ category: null });
    expect(codes(validateStory(unfiled, 'draft').errors)).toEqual([]);
    expect(codes(validateStory(unfiled, 'draft').warnings)).toContain('CATEGORY_MISSING');
    expect(codes(validateStory(unfiled, 'publish').errors)).toEqual(['CATEGORY_MISSING']);
    // a category is named by its slug, at any stage
    expect(codes(validateStory(story({ category: 'Animal fables' }), 'draft').errors)).toEqual(['CATEGORY']);
  });

  it('knows the languages and traditions, and lets the language be left out', () => {
    expect(validateStory(story({ language: undefined })).errors).toEqual([]);
    expect(validateStory(story({ language: 'ku' })).errors).toEqual([]);
    expect(codes(validateStory(story({ language: 'tr' })).errors)).toEqual(['LANGUAGE']);
    for (const tradition of ['traditional', 'adapted', 'original']) {
      expect(codes(validateStory(story({ tradition, source: 'Gundê Rojînê' })).errors)).toEqual([]);
    }
    expect(codes(validateStory(story({ tradition: 'folklore' })).errors)).toEqual(['TRADITION']);
  });

  it('asks a traditional or adapted story for its source, without insisting', () => {
    expect(codes(validateStory(story({ tradition: 'adapted' })).warnings)).toEqual(['SOURCE_MISSING']);
    expect(codes(validateStory(story({ tradition: 'adapted' })).errors)).toEqual([]);
    expect(codes(validateStory(story({ tradition: 'traditional', source: '  ' })).warnings)).toEqual(['SOURCE_MISSING']);
    expect(codes(validateStory(story({ tradition: 'traditional', source: 'Oral tradition, Botan' })).warnings)).toEqual([]);
    expect(codes(validateStory(story({ tradition: 'original' })).warnings)).toEqual([]);
  });

  it('keeps the attribution within its limits and the source address on https', () => {
    expect(codes(validateStory(story({ author: 'x'.repeat(121) })).errors)).toEqual(['AUTHOR_TOO_LONG']);
    expect(codes(validateStory(story({ source: 'x'.repeat(301) })).errors)).toEqual(['SOURCE_TOO_LONG']);
    expect(codes(validateStory(story({ attributionNote: 'x'.repeat(601) })).errors)).toEqual(['ATTRIBUTION_NOTE_TOO_LONG']);
    expect(codes(validateStory(story({ cover: 'x'.repeat(81) })).errors)).toEqual(['COVER_TOO_LONG']);
    expect(codes(validateStory(story({ sourceUrl: `https://example.org/${'x'.repeat(500)}` })).errors)).toEqual(['SOURCE_URL_TOO_LONG']);
    expect(codes(validateStory(story({ sourceUrl: 'http://example.org/tale' })).errors)).toEqual(['SOURCE_URL']);
    expect(codes(validateStory(story({ sourceUrl: 'example.org/tale' })).errors)).toEqual(['SOURCE_URL']);
    expect(codes(validateStory(story({ sourceUrl: 'https://' })).errors)).toEqual(['SOURCE_URL']);
    expect(codes(validateStory(story({ sourceUrl: 'https://example.org/tale' })).errors)).toEqual([]);
    expect(codes(validateStory(story({ author: 'Çîroka gelêrî', source: 'Botan', attributionNote: 'Legend, not history.' })).errors)).toEqual([]);
  });

  it('takes a reading time as whole minutes, one to a hundred and twenty', () => {
    expect(codes(validateStory(story({ readingMinutes: 1 })).errors)).toEqual([]);
    expect(codes(validateStory(story({ readingMinutes: 120 })).errors)).toEqual([]);
    expect(codes(validateStory(story({ readingMinutes: null })).errors)).toEqual([]);
    for (const bad of [0, 121, 2.5, -1]) expect(codes(validateStory(story({ readingMinutes: bad })).errors)).toEqual(['READING_MINUTES']);
  });

  it('wants a translation in an interface language with exactly the text’s paragraphs', () => {
    const en = ['Rojîn is ten years old.', 'One day the teacher says they will go to the mountain.', 'On the mountain they see red flowers.'];
    expect(validateStory(story({ translations: { en: en.join('\n\n'), de: en.join('\n\n') } })).errors).toEqual([]);
    const short = validateStory(story({ translations: { en: en.slice(0, 2).join('\n\n') } }));
    expect(short.errors).toEqual([
      {
        code: 'TRANSLATION_PARAGRAPHS',
        path: 'translations.en',
        message: 'the translation has 2 paragraphs and the text 3: they are shown side by side, so separate them the same way',
      },
    ]);
    // one paragraph too many, and a translation written as one block
    expect(codes(validateStory(story({ translations: { en: [...en, 'And then.'].join('\n\n') } })).errors)).toEqual(['TRANSLATION_PARAGRAPHS']);
    expect(codes(validateStory(story({ translations: { en: en.join(' ') } })).errors)).toEqual(['TRANSLATION_PARAGRAPHS']);
    expect(codes(validateStory(story({ translations: { klingon: en.join('\n\n') } })).errors)).toEqual(['TRANSLATION_LOCALE']);
    expect(codes(validateStory(story({ translations: { en: 'x'.repeat(24_001) } })).errors)).toContain('TRANSLATION_TOO_LONG');
    // the same rule in a draft: a misaligned translation is wrong at any stage
    expect(codes(validateStory(story({ translations: { en: en[0]! } }), 'draft').errors)).toEqual(['TRANSLATION_PARAGRAPHS']);
  });
});

describe('sagas and their sections', () => {
  const paragraphs = BODY.split('\n\n');
  // an introduction, then two sections of the same short text, 656 words in all
  const SAGA = [
    ...paragraphs,
    '## Beşa yekem',
    ...paragraphs,
    ...paragraphs,
    ...paragraphs,
    '## Beşa duyem',
    ...paragraphs,
    ...paragraphs,
    ...paragraphs,
    ...paragraphs,
  ].join('\n\n');
  const bank = story().questions;
  const saga = (over: Partial<StoryInput> = {}): StoryInput =>
    story({ body: SAGA, questions: [...bank, ...bank, ...bank.slice(0, 3)], ...over });

  it('takes a legend of six hundred words and more, told in at least two sections', () => {
    expect(storyLengthFor('kurmanci', countStoryWords(SAGA))).toBe('saga');
    expect(validateStory(saga())).toEqual({ errors: [], warnings: [] });
    // fifteen questions at least, as for a long story
    expect(codes(validateStory(saga({ questions: bank })).errors)).toEqual(['BANK_TOO_SMALL']);
  });

  it('lets a draft saga wait for its sections, and publishes none without two', () => {
    const one = saga({ body: SAGA.replace('## Beşa duyem\n\n', '') });
    expect(storyLengthFor('kurmanci', countStoryWords(one.body))).toBe('saga');
    expect(codes(validateStory(one, 'draft').errors)).toEqual([]);
    expect(codes(validateStory(one, 'draft').warnings)).toEqual(['SAGA_SECTIONS']);
    expect(validateStory(one, 'publish').errors).toEqual([
      {
        code: 'SAGA_SECTIONS',
        path: 'body',
        message: 'a saga is told in sections: give it at least 2 headings, each a paragraph of its own starting with “## ” (it has 1)',
      },
    ]);
    // a shorter story may have sections, and need not
    expect(validateStory(story({ body: `${BODY}\n\n## Dawî\n\n${paragraphs[0]}` })).errors).toEqual([]);
  });

  it('keeps a heading to one short line, and notes a section with no text', () => {
    const head = (heading: string): StoryInput => story({ body: `${BODY}\n\n${heading}\n\n${paragraphs[0]}` });
    expect(validateStory(head(`## ${'Dirêj '.repeat(15)}`)).errors.map((e) => [e.code, e.path])).toEqual([['HEADING_TOO_LONG', 'body.paragraphs[3]']]);
    // a heading typed on the line above the text, without the empty line between them
    expect(codes(validateStory(head('## Destpêk\nRojîn hat. Ew çû.')).errors)).toContain('HEADING_SENTENCES');
    expect(codes(validateStory(story({ body: `${BODY}\n\n## Dawî` })).warnings)).toEqual(['HEADING_EMPTY_SECTION']);
    expect(codes(validateStory(story({ body: `${BODY}\n\n## Yek\n\n## Du\n\n${paragraphs[0]}` })).warnings)).toEqual(['HEADING_EMPTY_SECTION']);
  });

  it('never points a question’s evidence at a heading', () => {
    const headed = story({ body: `## Destpêk\n\n${BODY}`, questions: bank.map((q) => (q.evidenceParagraph === null ? q : { ...q, evidenceParagraph: q.evidenceParagraph + 1 })) });
    expect(validateStory(headed).errors).toEqual([]);
    const atHeading = { ...headed, questions: [...headed.questions.slice(1), question({ evidenceParagraph: 0, evidenceSentence: null })] };
    expect(validateStory(atHeading).errors.map((e) => [e.code, e.path])).toEqual([['EVIDENCE_HEADING', 'questions[5].evidenceParagraph']]);
  });

  it('wants every translation to keep the headings where the text has them', () => {
    const body = `${BODY}\n\n## Dawî\n\n${paragraphs[0]}`;
    const en = ['Rojîn is ten.', 'One day they go to the mountain.', 'They see red flowers.'];
    expect(validateStory(story({ body, translations: { en: [...en, '## The end', en[0]].join('\n\n') } })).errors).toEqual([]);
    expect(validateStory(story({ body, translations: { en: [...en, 'The end', en[0]].join('\n\n') } })).errors).toEqual([
      { code: 'TRANSLATION_HEADINGS', path: 'translations.en', message: 'paragraph 4 is a heading in the text: start the translated one with “## ” too' },
    ]);
    expect(codes(validateStory(story({ translations: { en: ['## Rojîn is ten.', ...en.slice(1)].join('\n\n') } })).errors)).toEqual(['TRANSLATION_HEADINGS']);
  });
});

describe('what a legend carries besides its text', () => {
  const withQuestionTranslations = (translations: StoryQuestionInput['translations']): StoryInput =>
    story({ questions: [question({ translations }), ...story().questions.slice(1)] });

  it('takes each question in interface languages, with as many options in the same order or none', () => {
    const de = { prompt: 'Wie alt ist Rojîn?', options: ['Acht', 'Zehn', 'Zwölf'], explanation: 'Die Geschichte sagt es.' };
    expect(validateStory(withQuestionTranslations({ de, en: { prompt: 'How old?', options: ['Eight', 'Ten', 'Twelve'] } })).errors).toEqual([]);
    expect(validateStory(withQuestionTranslations({ de: { prompt: 'Wie alt ist Rojîn?', options: [] } })).errors).toEqual([]);
    expect(codes(validateStory(withQuestionTranslations({ xx: de })).errors)).toEqual(['QUESTION_TRANSLATION_LOCALE']);
    expect(validateStory(withQuestionTranslations({ de: { ...de, options: ['Acht', 'Zehn'] } })).errors).toEqual([
      {
        code: 'QUESTION_TRANSLATION_OPTIONS',
        path: 'questions[0].translations.de.options',
        message: 'the question has 3 options and this translation 2: translate each, in the same order',
      },
    ]);
    expect(codes(validateStory(withQuestionTranslations({ de: { ...de, options: ['Acht', ' ', 'Zwölf'] } })).errors)).toEqual(['QUESTION_TRANSLATION_OPTION_EMPTY']);
    expect(codes(validateStory(withQuestionTranslations({ de: { ...de, prompt: '' } })).errors)).toEqual(['QUESTION_TRANSLATION_PROMPT_EMPTY']);
    expect(codes(validateStory(withQuestionTranslations({ de: { ...de, explanation: 'x'.repeat(161) } })).errors)).toEqual([
      'QUESTION_TRANSLATION_EXPLANATION_TOO_LONG',
    ]);
  });

  it('takes the title and summary per language, within the limits of the Kurdish ones', () => {
    expect(validateStory(story({ metaTranslations: { en: { title: 'Red flowers' }, de: { title: 'Rote Blumen', summary: 'Ein Ausflug.' } } })).errors).toEqual([]);
    expect(codes(validateStory(story({ metaTranslations: { en: {} } })).errors)).toEqual(['META_TRANSLATION_EMPTY']);
    expect(codes(validateStory(story({ metaTranslations: { en: { title: 'x'.repeat(121) } } })).errors)).toEqual(['META_TITLE_TOO_LONG']);
    expect(codes(validateStory(story({ metaTranslations: { en: { summary: 'x'.repeat(301) } } })).errors)).toEqual(['META_SUMMARY_TOO_LONG']);
    expect(codes(validateStory(story({ metaTranslations: { klingon: { title: 'x' } } })).errors)).toEqual(['META_TRANSLATION_LOCALE']);
  });

  it('keeps the questions to think about to a handful, each written', () => {
    const reflection = { text: 'Tu çi difikirî?', translations: { en: 'What do you think?' } };
    expect(validateStory(story({ reflections: [reflection] })).errors).toEqual([]);
    expect(codes(validateStory(story({ reflections: Array.from({ length: 7 }, () => reflection) })).errors)).toEqual(['REFLECTIONS_TOO_MANY']);
    expect(codes(validateStory(story({ reflections: [{ text: ' ' }] })).errors)).toEqual(['REFLECTION_EMPTY']);
    expect(codes(validateStory(story({ reflections: [{ ...reflection, translations: { en: '' } }] })).errors)).toEqual(['REFLECTION_TRANSLATION_EMPTY']);
    expect(codes(validateStory(story({ reflections: [{ ...reflection, translations: { xx: 'x' } }] })).errors)).toEqual(['REFLECTION_TRANSLATION_LOCALE']);
  });

  it('files each note under what it is about, with a title and a text in every language it has', () => {
    const note = { kind: 'history', title: 'Dîrok', body: 'Kela Dimdimê li nêzî Ûrmiyê ye.', translations: { en: { title: 'History', body: 'The fortress is near Urmia.' } } };
    expect(validateStory(story({ notes: [note] })).errors).toEqual([]);
    expect(codes(validateStory(story({ notes: [{ ...note, kind: 'gossip' }] })).errors)).toEqual(['NOTE_KIND']);
    expect(codes(validateStory(story({ notes: [{ ...note, title: '', body: '' }] })).errors)).toEqual(['NOTE_TITLE_EMPTY', 'NOTE_BODY_EMPTY']);
    expect(codes(validateStory(story({ notes: [{ ...note, translations: { en: { title: 'History', body: '' } } }] })).errors)).toEqual(['NOTE_TRANSLATION_EMPTY']);
    expect(codes(validateStory(story({ notes: Array.from({ length: 5 }, () => note) })).errors)).toEqual(['NOTES_TOO_MANY']);
  });

  it('lists sources of a known kind, on https, and counts them as naming where a story comes from', () => {
    const source = { title: 'Mem û Zîn', author: 'Ehmedê Xanî', type: 'literary', url: 'https://example.org/mem-u-zin' };
    expect(validateStory(story({ tradition: 'traditional', sources: [source] }))).toEqual({ errors: [], warnings: [] });
    expect(codes(validateStory(story({ sources: [{ ...source, url: 'http://example.org' }] })).errors)).toEqual(['SOURCE_ENTRY_URL']);
    expect(codes(validateStory(story({ sources: [{ ...source, url: null, note: null, author: null }] })).errors)).toEqual([]);
    expect(codes(validateStory(story({ sources: [{ ...source, type: 'rumour' }] })).errors)).toEqual(['SOURCE_TYPE']);
    expect(codes(validateStory(story({ sources: [{ ...source, title: ' ' }] })).errors)).toEqual(['SOURCE_TITLE_EMPTY']);
    expect(codes(validateStory(story({ sources: Array.from({ length: 9 }, () => source) })).errors)).toEqual(['SOURCES_TOO_MANY']);
  });

  it('records each language’s review as reviewed or unreviewed, by an account, at a time', () => {
    const by = '2f1c2b3a-1d4e-4f5a-8b6c-7d8e9f0a1b2c';
    expect(validateStory(story({ translationReview: { en: { status: 'reviewed', by, at: '2026-11-01T10:00:00.000Z', note: 'Read.' }, de: { status: 'unreviewed' } } })).errors).toEqual([]);
    expect(codes(validateStory(story({ translationReview: { en: { status: 'approved' as never } } })).errors)).toEqual(['TRANSLATION_REVIEW_STATUS']);
    expect(codes(validateStory(story({ translationReview: { en: { status: 'reviewed', by: 'someone' } } })).errors)).toEqual(['TRANSLATION_REVIEW_BY']);
    expect(codes(validateStory(story({ translationReview: { en: { status: 'reviewed', at: 'yesterday' } } })).errors)).toEqual(['TRANSLATION_REVIEW_AT']);
    expect(codes(validateStory(story({ translationReview: { xx: { status: 'reviewed' } } })).errors)).toEqual(['TRANSLATION_REVIEW_LOCALE']);
  });
});

describe('storySlugFor', () => {
  it('spells a Kurmancî title in plain letters', () => {
    expect(storySlugFor('Qelema Şîn', 'kurmanci')).toBe('qelema-sin');
    expect(storySlugFor('  Çîroka Rovî û Hirç!  ', 'kurmanci')).toBe('ciroka-rovi-u-hirc');
    expect(storySlugFor('Newroz — 2026', 'kurmanci')).toBe('newroz-2026');
    expect(storySlugFor('Café', 'kurmanci')).toBe('cafe');
    const long = storySlugFor(`${'Dapîr '.repeat(13)}x`, 'kurmanci');
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long.endsWith('-')).toBe(false);
    expect(isStorySlug(long)).toBe(true);
  });

  it('gives a Soranî title, or one too short to spell, a placeholder to edit', () => {
    const zero = () => 0;
    expect(storySlugFor('کلیلی ماڵەوە', 'sorani', zero)).toBe('sorani-aaaaaa');
    expect(storySlugFor('کلیلی ماڵەوە', 'sorani')).toMatch(/^sorani-[a-z2-9]{6}$/);
    expect(storySlugFor('Av', 'kurmanci', zero)).toBe('kurmanci-aaaaaa');
    expect(storySlugFor('!!!', 'kurmanci')).toMatch(/^kurmanci-[a-z2-9]{6}$/);
  });

  it('checks a slug the way the table does', () => {
    expect(isStorySlug('qelema-sin')).toBe(true);
    expect(isStorySlug('ab')).toBe(false);
    expect(isStorySlug('Qelema')).toBe(false);
    expect(isStorySlug('qelema_sin')).toBe(false);
    expect(isStorySlug(42)).toBe(false);
  });
});
