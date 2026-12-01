import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown, parseTip } from './grammar-markdown.js';

describe('parseInline', () => {
  it('splits bold and code from plain text, and leaves an unclosed marker alone', () => {
    expect(parseInline('a **b** c `d`')).toEqual([{ text: 'a ' }, { text: 'b', bold: true }, { text: ' c ' }, { text: 'd', code: true }]);
    expect(parseInline('a ** b')).toEqual([{ text: 'a ** b' }]);
  });

  it('reads a single asterisk pair as italic, as the course’s notes set their Kurdish examples', () => {
    expect(parseInline('*Ez baş im.* I am well. · *Ez Hamo me.*')).toEqual([
      { text: 'Ez baş im.', italic: true },
      { text: ' I am well. · ' },
      { text: 'Ez Hamo me.', italic: true },
    ]);
    // bold beside an italic, and asterisks that are not emphasis
    expect(parseInline('**ez … im** (*Ez baş im.*)')).toEqual([{ text: 'ez … im', bold: true }, { text: ' (' }, { text: 'Ez baş im.', italic: true }, { text: ')' }]);
    expect(parseInline('2 * 3 = 6, and a lone * here')).toEqual([{ text: '2 * 3 = 6, and a lone * here' }]);
  });

  it('keeps Kurdish letters intact', () => {
    expect(parseInline('**sêv** û **av**')).toEqual([{ text: 'sêv', bold: true }, { text: ' û ' }, { text: 'av', bold: true }]);
  });
});

describe('parseMarkdown', () => {
  it('reads a seeded grammar note as headings, paragraphs and bullets', () => {
    const md = '# Silavkirin\n\nKurmanji greetings are simple:\n\n- **Silav** — hello\n- **Spas** — thank you';
    expect(parseMarkdown(md)).toEqual([
      { type: 'heading', level: 1, spans: [{ text: 'Silavkirin' }] },
      { type: 'paragraph', spans: [{ text: 'Kurmanji greetings are simple:' }] },
      {
        type: 'bullets',
        items: [
          [{ text: 'Silav', bold: true }, { text: ' — hello' }],
          [{ text: 'Spas', bold: true }, { text: ' — thank you' }],
        ],
      },
    ]);
  });

  it('keeps a fenced block as written, and never reads markup as anything but text', () => {
    expect(parseMarkdown('```\nEz diçim\n```')).toEqual([{ type: 'code', text: 'Ez diçim' }]);
    expect(parseMarkdown('<img src=x onerror=alert(1)>')).toEqual([
      { type: 'paragraph', spans: [{ text: '<img src=x onerror=alert(1)>' }] },
    ]);
  });
});

describe('marked text', () => {
  it('sets a marked piece apart inside a bold example, keeping its style', () => {
    expect(parseInline('**Ez sêv==ê== dixwim.**')).toEqual([
      { text: 'Ez sêv', bold: true },
      { text: 'ê', bold: true, mark: true },
      { text: ' dixwim.', bold: true },
    ]);
    expect(parseInline('`a==b==c`')).toEqual([{ text: 'a==b==c', code: true }]);
  });
});

describe('parseTip', () => {
  const tip = '**Hevalo:** “Am” is an ending.\n\n- **Ez baş ==im==.** I am well.\n- **Ez Hamo ==me==.**\n\n**Xezo:** After a vowel, *im* is *me*.';

  it('reads a note told by the characters as cards: a line each and the examples under it', () => {
    expect(parseTip(tip)).toEqual([
      {
        who: 'hevalo',
        says: [{ text: '“Am” is an ending.' }],
        examples: [
          {
            kurdish: [
              { text: 'Ez baş ', bold: true },
              { text: 'im', bold: true, mark: true },
              { text: '.', bold: true },
            ],
            meaning: [{ text: 'I am well.' }],
          },
          {
            kurdish: [
              { text: 'Ez Hamo ', bold: true },
              { text: 'me', bold: true, mark: true },
              { text: '.', bold: true },
            ],
            meaning: [],
          },
        ],
      },
      { who: 'xezo', says: [{ text: 'After a vowel, ' }, { text: 'im', italic: true }, { text: ' is ' }, { text: 'me', italic: true }, { text: '.' }], examples: [] },
    ]);
  });

  it('reads anything else as an ordinary note', () => {
    expect(parseTip('**Ez baş im.** I am well.')).toBeNull();
    expect(parseTip('**Hevalo:** Hi.\n\nA line nobody says.')).toBeNull();
    expect(parseTip('**Hevalo:** Hi.\n\n- an example with no Kurdish')).toBeNull();
    expect(parseTip('**Baran:** Hi.')).toBeNull();
    expect(parseTip('# Heading\n\n**Hevalo:** Hi.')).toBeNull();
    expect(parseTip('')).toBeNull();
  });
});
