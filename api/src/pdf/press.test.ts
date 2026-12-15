/**
 * The press (press.ts): Arabic and Soranî shaped into their joined forms in the Arabic face, a line laid out by the
 * bidirectional algorithm with each Kurmanji stretch keeping its own order, brackets and quotation marks mirrored, a line
 * of right-to-left text written into the file as one piece, left to right as it stands, and a narrow no-break space set
 * as a plain one.
 */
import { describe, expect, it } from 'vitest';
import { Press, shapedRun, type Line, type Type } from './press.js';

const SIZE = { w: 419.53, h: 595.28 };
const make = (rtl: boolean): Press => new Press({ title: 'a test of the press', subject: 'a test', size: SIZE, lang: rtl ? 'ar' : 'en', rtl });
const press = make(false);
const type: Type = { font: 'body', size: 10, color: '#000000', lead: 12 };

/** A line as it stands on paper, left to right: each run's text as it is handed to the font, which reverses Arabic runs. */
const onPaper = (line: Line): string[] => [...line.runs].sort((a, b) => a.x - b.x).map((r) => (r.rtl ? `${r.text}←` : r.text));

describe('a line written right to left', () => {
  it('reads from the right, and a Kurmanji word in it keeps its own order', () => {
    const line = press.layout('كلمة sêv تعني تفاحة', type);
    expect(onPaper(line)).toEqual(['تفاحة←', 'تعني←', 'sêv', 'كلمة←']);
    // the runs themselves are in reading order, each where it stands
    expect(line.runs.map((r) => r.text)).toEqual(['كلمة', 'sêv', 'تعني', 'تفاحة']);
    expect(line.runs[0]!.x).toBeGreaterThan(line.runs[1]!.x);
  });

  it('keeps a quoted Kurmanji sentence whole with its full stop', () => {
    expect(onPaper(press.layout('قال «Ez Hamo me.» الرجل', type))).toEqual(['الرجل←', '»←', 'Ez', 'Hamo', 'me.', '«←', 'قال←']);
  });

  it('ends an Arabic sentence that ends on a name with its own full stop, at its far left', () => {
    expect(onPaper(press.layout('أنا Hevalo.', type))).toEqual(['.←', 'Hevalo', 'أنا←']);
  });

  it('sets figures left to right, and mirrors brackets and quotation marks', () => {
    expect(onPaper(press.layout('رقم (12).', type))).toEqual([').←', '12', '(←', 'رقم←']);
    // a run of marks alone is turned round here; a run with Arabic in it is turned round by the font, its marks mirrored first
    expect(shapedRun(').', true)).toBe('.(');
    expect(shapedRun('(كتاب)', true)).toBe(')كتاب(');
    expect(shapedRun('Ez', false)).toBe('Ez');
  });

  it('holds what a no-break space joins as one run, set as a plain space', () => {
    const line = press.layout('كلمة Ji Amedê', type);
    expect(onPaper(line)).toEqual(['Ji Amedê', 'كلمة←']);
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
    const label: Type = { font: 'semi', size: 7, color: '#000000', lead: 10, tracking: 0.9 };
    expect(press.measure('قواعد', label.font, label.size, label.tracking)).toBe(press.measure('قواعد', label.font, label.size));
    expect(press.measure('sêv قواعد', 'body', 10)).toBeCloseTo(press.measure('sêv ', 'body', 10) + press.measure('قواعد', 'body', 10), 6);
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
    const rtl = make(true);
    const line = rtl.layout(said, type);
    const order = rtl.drawOrder(line, type);
    expect(order.map((d) => d.run.text)).toEqual(['تفاحة', ' ', 'تعني', ' ', 'sêv', ' ', 'كلمة']);
    expect(order.map((d) => d.index)).toEqual([3, -1, 2, -1, 1, -1, 0]);
    // each space starts where the word on its left ends, and ends before the next begins
    order.forEach((d, i) => {
      if (d.index >= 0) return;
      const left = order[i - 1]!.run;
      expect(d.run.x).toBeCloseTo(left.x + left.w, 6);
      expect(d.run.x + d.run.w).toBeLessThanOrEqual(order[i + 1]!.run.x + 1e-6);
    });
    // a line with no right-to-left text is drawn as it is, and so is every line in a language written left to right
    const plain = rtl.layout('Ez sêvê dixwim.', type);
    expect(rtl.drawOrder(plain, type)).toEqual(plain.runs.map((run, index) => ({ run, index })));
    expect(press.drawOrder(press.layout(said, type), type).map((d) => d.index)).toEqual([0, 1, 2, 3]);
  });

  it('is one text object, each run where its place in the line puts it', () => {
    const rtl = make(true);
    rtl.page('#ffffff');
    const ops = written(rtl, () => rtl.line(said, 36, 100, type));
    expect(ops.filter((op) => op === 'BT')).toHaveLength(1);
    expect(ops.filter((op) => op === 'ET')).toHaveLength(1);
    const inside = ops.slice(ops.indexOf('BT'), ops.indexOf('ET'));
    expect(inside.filter((op) => op.endsWith(' cm'))).toEqual([]);
    expect(ops.filter((op) => op === 'q')).toHaveLength(ops.filter((op) => op === 'Q').length);
    // where each run starts on the page, left to right
    const starts = inside.map((op) => /^1 0 0 1 (\S+) \S+ Tm$/.exec(op)).filter((m) => m !== null).map((m) => Number(m[1]));
    const line = rtl.layout(said, type);
    const order = rtl.drawOrder(line, type);
    expect(starts).toHaveLength(order.length);
    order.forEach((d, i) => expect(starts[i], d.run.text).toBeCloseTo(36 + d.run.x, 4));
  });
});

describe('the press', () => {
  it('sets a narrow no-break space as a plain one, which every face has', () => {
    const sheet = make(false);
    sheet.page('#ffffff');
    const plain = sheet.line('Bonjour !', 36, 100, type);
    expect(sheet.line('Bonjour !', 36, 100, type)).toBeCloseTo(plain, 6);
    expect(sheet.fit('Bonjour !', plain + 1, type)).toBe(type);
  });

  it('shrinks a line that does not fit, no further than it is allowed', () => {
    const name = 'Hevalo Hamo Xezal Sêvan Nazê';
    const wide = press.measure(name, type.font, type.size);
    const fitted = press.fit(name, wide * 0.8, type, 0.5);
    expect(fitted.size).toBeLessThan(type.size);
    expect(press.measure(name, fitted.font, fitted.size)).toBeLessThanOrEqual(wide * 0.8 + 0.01);
    expect(press.fit(name, wide * 0.1, type, 0.5).size).toBeCloseTo(type.size * 0.5, 0);
  });

  it('names Hevalo as the file’s author', () => {
    expect((press.doc as unknown as { info: { Author?: string } }).info.Author).toBe('Hevalo');
  });
});
