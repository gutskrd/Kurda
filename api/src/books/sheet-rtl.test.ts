/**
 * The press in a language written right to left (sheet.ts): Arabic and Soranî shaped into their joined forms in the
 * Arabic face, a paragraph laid out by the bidirectional algorithm with each Kurmanji stretch keeping its own order and
 * its full stop, brackets and quotation marks mirrored, a word coloured in part kept joined, every page drawn as the
 * mirror image of the book with text and drawings the right way round, and a line of right-to-left text written into
 * the file as one piece, left to right as it stands, with spaces between its words.
 */
import { describe, expect, it } from 'vitest';
import { PAGE, Press, shapedRun, type Line, type Span, type Type } from './sheet.js';
import { wordingFor } from './wording.js';

const press = new Press('a test of the press, right to left');
const type: Type = { font: 'body', size: 10, color: '#000000', lead: 12 };

/** A line as it stands on paper, left to right: each run's text as it is handed to the font, which reverses Arabic runs. */
const onPaper = (line: Line): string[] => [...line.runs].sort((a, b) => a.x - b.x).map((r) => (r.rtl ? `${r.text}←` : r.text));
const one = (text: string | readonly Span[]): Line => {
  const [line] = press.wrap(text, Infinity, type);
  return line!;
};

describe('a paragraph written right to left', () => {
  it('reads from the right, and a Kurmanji word in it keeps its own order', () => {
    const line = one('كلمة sêv تعني تفاحة');
    expect(onPaper(line)).toEqual(['تفاحة←', 'تعني←', 'sêv', 'كلمة←']);
    // the runs themselves are in reading order, each where it stands
    expect(line.runs.map((r) => r.text)).toEqual(['كلمة', 'sêv', 'تعني', 'تفاحة']);
    expect(line.runs[0]!.x).toBeGreaterThan(line.runs[1]!.x);
  });

  it('keeps a Kurmanji sentence whole with its full stop, whether set apart in its own face or quoted', () => {
    expect(onPaper(one([{ text: 'Ez sêvê dixwim.', font: 'semi' }, { text: ' أنا آكل التفاحة.' }]))).toEqual(['التفاحة.←', 'آكل←', 'أنا←', 'Ez', 'sêvê', 'dixwim.']);
    expect(onPaper(one('قال «Ez Hamo me.» الرجل'))).toEqual(['الرجل←', '»←', 'Ez', 'Hamo', 'me.', '«←', 'قال←']);
    // an example split by its marked ending is still one
    expect(onPaper(one([{ text: 'Ez baş ', font: 'semi' }, { text: 'im', font: 'semi' }, { text: '.', font: 'semi' }, { text: ' أنا بخير.' }]))).toEqual(['بخير.←', 'أنا←', 'Ez', 'baş', 'im.']);
  });

  it('keeps the tint behind a marked ending, and only behind it, whichever way the paragraph runs', () => {
    const marked = (meaning: string): Span[] => [{ text: 'Ez baş ', font: 'semi' }, { text: 'im', font: 'semi', color: '#123456', back: '#abcdef' }, { text: '.', font: 'semi' }, { text: meaning }];
    for (const line of [one(marked(' I am well.')), one(marked(' أنا بخير.'))]) {
      expect(line.runs.filter((r) => r.back).map((r) => [r.text, r.color, r.back])).toEqual([['im', '#123456', '#abcdef']]);
    }
    // in the Arabic paragraph the marked ending still stands at the end of its Kurmanji, read left to right
    expect(onPaper(one(marked(' أنا بخير.')))).toEqual(['بخير.←', 'أنا←', 'Ez', 'baş', 'im', '.']);
  });

  it('ends an Arabic sentence that ends on a name with its own full stop, at its far left', () => {
    expect(onPaper(one('أنا Hevalo.'))).toEqual(['.←', 'Hevalo', 'أنا←']);
  });

  it('keeps a Kurmanji word apart from a mark after it in the language’s own words', () => {
    expect(onPaper(one([{ text: 'Bi xêr hatî!' }, { text: ' f · مرحبا', font: 'italic' }]))).toEqual(['مرحبا←', '·←', 'f', 'Bi', 'xêr', 'hatî!']);
  });

  it('sets figures left to right, and mirrors brackets and quotation marks', () => {
    expect(onPaper(one('رقم (12).'))).toEqual([').←', '12', '(←', 'رقم←']);
    // a run of marks alone is turned round here; a run with Arabic in it is turned round by the font, its marks mirrored first
    expect(shapedRun(').', true)).toBe('.(');
    expect(shapedRun('(كتاب)', true)).toBe(')كتاب(');
    expect(shapedRun('Ez', false)).toBe('Ez');
  });

  it('leaves a paragraph with no Arabic in it as it was', () => {
    const line = one('Ez sêvê dixwim, tu çay vedixwî.');
    expect(line.runs).toEqual([{ text: 'Ez sêvê dixwim, tu çay vedixwî.', font: 'body', color: '#000000', x: 0, spaced: false }]);
  });

  it('keeps a word coloured in part joined across the change', () => {
    const line = one([{ text: 'ب' }, { text: 'ا', font: 'bold', color: '#862be2' }, { text: 'ب' }]);
    expect(line.runs.map((r) => [r.text, r.joinBefore ?? false, r.joinAfter ?? false])).toEqual([
      ['ب', false, true],
      ['ا', true, true],
      ['ب', true, false],
    ]);
  });
});

describe('Arabic script', () => {
  /** The glyphs the Arabic face gives a word, in the order they stand on paper. */
  const glyphs = (word: string): string[] => {
    const doc = press.doc as unknown as { font(name: string): unknown; _font: { font: { layout(text: string, features: unknown): { glyphs: Array<{ name: string }> } } } };
    doc.font('arabic-body');
    return doc._font.font.layout(word, { ccmp: false }).glyphs.map((g) => g.name);
  };

  it('is shaped into its joined forms, Soranî letters among them, and set right to left', () => {
    // سلام: an initial sin joined to the lam-alef ligature, and the mim alone, read from the right
    expect(glyphs('سلام')).toEqual(['uni0645', 'uni06440627.fina', 'uni0633.init']);
    // Soranî: گ joins و, which never joins the letter after it, so ڵ stands alone; ێ in the middle of ئێوارە is joined both ways
    expect(glyphs('گوڵ')).toEqual(['uni06B5', 'uni0648.fina', 'uni06AF.init']);
    expect(glyphs('ئێوارە')).toEqual(['uni06D5', 'uni0631', 'uni0627', 'uni0648.fina', 'uni06CE.medi', 'uni0626.init']);
    expect(glyphs('ڕۆژ')).toEqual(['uni0698', 'uni06C6', 'uni0695']);
  });

  it('is measured in its own face, larger than the Latin beside it, and never spaced out', () => {
    const label: Type = { font: 'bold', size: 7, color: '#000000', lead: 10, tracking: 0.9 };
    expect(press.measure('قواعد', label.font, label.size, label.tracking)).toBe(press.measure('قواعد', label.font, label.size));
    expect(press.measure('sêv قواعد', 'body', 10)).toBeCloseTo(press.measure('sêv ', 'body', 10) + press.measure('قواعد', 'body', 10), 6);
  });
});

describe('a book written right to left', () => {
  /** The mirrors the writer is given while `draw` runs (it turns its own text upside down besides, which is not one). */
  const transforms = (p: Press, draw: () => void): number[][] => {
    const seen: number[][] = [];
    const doc = p.doc as unknown as { transform: (...m: number[]) => unknown };
    const transform = doc.transform.bind(doc);
    doc.transform = (...m: number[]) => (m[0] === -1 && seen.push(m), transform(...m));
    try {
      draw();
    } finally {
      doc.transform = transform;
    }
    return seen;
  };

  it('draws each page through a mirror, and each run of text and each drawing the right way round', () => {
    const rtl = new Press('mirrored', 'Hevalo', wordingFor('ar'));
    expect(rtl.rtl).toBe(true);
    const page = transforms(rtl, () => rtl.page());
    expect(page).toContainEqual([-1, 0, 0, 1, 419.53, 0]);
    // a line of Kurmanji set at the left is turned back round where the mirror puts it, at the right
    const line = transforms(rtl, () => rtl.line('Silav!', 36, 100, type));
    const w = rtl.measure('Silav!', type.font, type.size);
    expect(line).toEqual([[-1, 0, 0, 1, 72 + w, 0]]);
    // and in an upright stretch it is drawn as it is written, the stretch as a whole mirrored
    const upright = transforms(rtl, () => rtl.upright(36, 100, () => rtl.line('Silav!', 36, 100, type)));
    expect(upright).toEqual([[-1, 0, 0, 1, 172, 0]]);
  });

  it('prints nothing mirrored in a book written left to right', () => {
    const ltr = new Press('plain', 'Hevalo', wordingFor('de'));
    expect(ltr.rtl).toBe(false);
    expect(transforms(ltr, () => ltr.page())).toEqual([]);
    expect(transforms(ltr, () => ltr.line('Silav!', 36, 100, type))).toEqual([]);
  });
});

describe('a line of right-to-left text in the file', () => {
  /** What the press writes into the page while `draw` runs, an operator a line. */
  const written = (p: Press, draw: () => void): string[] => {
    const page = (p.doc as unknown as { page: { write(data: string): void } }).page;
    const write = page.write.bind(page);
    const out: string[] = [];
    page.write = (data: string) => {
      out.push(data);
      write(data);
    };
    try {
      draw();
    } finally {
      page.write = write;
    }
    return out;
  };
  const said = 'كلمة sêv تعني تفاحة';

  it('is drawn left to right as it stands on paper, with a space at the start of each gap between its words', () => {
    const rtl = new Press('mirrored', 'Hevalo', wordingFor('ar'));
    const [line] = rtl.wrap(said, Infinity, type);
    const order = rtl.drawOrder(line!, type);
    expect(order.map((d) => d.run.text)).toEqual(['تفاحة', ' ', 'تعني', ' ', 'sêv', ' ', 'كلمة']);
    expect(order.map((d) => d.index)).toEqual([3, -1, 2, -1, 1, -1, 0]);
    // each space starts where the word on its left ends, and ends before the next begins
    order.forEach((d, i) => {
      if (d.index >= 0) return;
      const left = order[i - 1]!.run;
      expect(d.run.x).toBeCloseTo(left.x + left.w!, 6);
      expect(d.run.x + d.run.w!).toBeLessThanOrEqual(order[i + 1]!.run.x + 1e-6);
    });
    // a line with no right-to-left text is drawn as it is, and so is every line of a book written left to right
    const [plain] = rtl.wrap('Ez sêvê dixwim.', Infinity, type);
    expect(rtl.drawOrder(plain!, type)).toEqual([{ run: plain!.runs[0], index: 0 }]);
    expect(press.drawOrder(one(said), type).map((d) => d.index)).toEqual([0, 1, 2, 3]);
  });

  it('is one text object, each run where the page’s mirror put it, with nothing turned inside it', () => {
    const rtl = new Press('mirrored', 'Hevalo', wordingFor('ar'));
    rtl.page();
    const [line] = rtl.wrap(said, Infinity, type);
    const ops = written(rtl, () => rtl.set([line!], 36, 100, type));
    expect(ops.filter((op) => op === 'BT')).toHaveLength(1);
    expect(ops.filter((op) => op === 'ET')).toHaveLength(1);
    const inside = ops.slice(ops.indexOf('BT'), ops.indexOf('ET'));
    expect(inside.filter((op) => op.endsWith(' cm'))).toEqual([]);
    expect(ops.filter((op) => op === 'q')).toHaveLength(ops.filter((op) => op === 'Q').length);
    // where each run starts on the page, left to right: as far from the page's left as its place in the line puts it
    const starts = inside.map((op) => /^1 0 0 1 (\S+) \S+ Tm$/.exec(op)).filter((m) => m !== null).map((m) => Number(m[1]));
    const order = rtl.drawOrder(line!, type);
    expect(starts).toHaveLength(order.length);
    order.forEach((d, i) => expect(starts[i], d.run.text).toBeCloseTo(PAGE.w - 36 - line!.width + d.run.x, 4));
    // a line of Kurmanji alone is written as before, one run in one text object of its own
    const kurmanji = written(rtl, () => rtl.line('Silav!', 36, 120, type));
    expect(kurmanji.filter((op) => op === 'BT')).toHaveLength(1);
    expect(kurmanji.some((op) => /^-1 0 0 1 \S+ 0 cm$/.test(op))).toBe(true);
  });
});
