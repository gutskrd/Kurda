/**
 * A small dependency-free markdown parser for grammar notes ("Tips"), shared so both apps read a note the same way:
 * headings (# to ###), paragraphs, bullet lists (- or *), fenced code blocks and inline **bold**, *italic*, `code` and
 * ==marked== (the piece of a Kurdish example a tip is about). The notes set every Kurdish example in bold or italics, so
 * an unknown italic would reach the learner as asterisks. It returns blocks and spans rather than HTML, so each client
 * draws them itself and nothing an editor writes becomes markup. A note written as the characters' cards reads as those
 * too (`parseTip`).
 */
import { CHARACTER_IDS, CHARACTER_NAMES, type CharacterId } from './characters/types.js';


export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  /** the part of an example the tip is about, shown apart from the rest */
  mark?: boolean;
}

export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; spans: Span[] }
  | { type: 'paragraph'; spans: Span[] }
  | { type: 'bullets'; items: Span[][] }
  | { type: 'code'; text: string };

/** Parse inline **bold**, *italic*, `code` and ==marked== text into styled spans. */
export function parseInline(text: string): Span[] {
  return styledSpans(text).flatMap(marked);
}

/** A span with its ==marked== parts split out, each keeping the span's style; code is left as written. */
function marked(span: Span): Span[] {
  if (span.code || !span.text.includes('==')) return [span];
  return span.text
    .split(/==([^=]+)==/)
    .map((text, i) => (i % 2 === 1 ? { ...span, text, mark: true } : { ...span, text }))
    .filter((s) => s.text !== '');
}

function styledSpans(text: string): Span[] {
  const spans: Span[] = [];
  let i = 0;
  let plain = '';
  const flush = () => {
    if (plain) spans.push({ text: plain });
    plain = '';
  };
  while (i < text.length) {
    if (text.startsWith('**', i)) {
      const end = text.indexOf('**', i + 2);
      if (end !== -1) {
        flush();
        spans.push({ text: text.slice(i + 2, end), bold: true });
        i = end + 2;
        continue;
      }
    }
    // A single asterisk opens an italic when a word follows and one closes it, as markdown reads it: "2 * 3" or a lone "*" stays.
    if (text[i] === '*' && text[i + 1] !== undefined && text[i + 1] !== '*' && !/\s/.test(text[i + 1]!)) {
      let end = text.indexOf('*', i + 1);
      while (end !== -1 && (text[end + 1] === '*' || /\s/.test(text[end - 1]!))) end = text.indexOf('*', end + 2);
      if (end !== -1) {
        flush();
        spans.push({ text: text.slice(i + 1, end), italic: true });
        i = end + 1;
        continue;
      }
    }
    if (text[i] === '`') {
      const end = text.indexOf('`', i + 1);
      if (end !== -1) {
        flush();
        spans.push({ text: text.slice(i + 1, end), code: true });
        i = end + 1;
        continue;
      }
    }
    plain += text[i];
    i += 1;
  }
  flush();
  return spans;
}

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  let bullets: Span[][] | null = null;

  const flushPara = () => {
    if (para.length) {
      blocks.push({ type: 'paragraph', spans: parseInline(para.join(' ')) });
      para = [];
    }
  };
  const flushBullets = () => {
    if (bullets) {
      blocks.push({ type: 'bullets', items: bullets });
      bullets = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      flushPara();
      flushBullets();
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i]!.trim().startsWith('```')) code.push(lines[i++]!);
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flushPara();
      flushBullets();
      blocks.push({
        type: 'heading',
        level: heading[1]!.length as 1 | 2 | 3,
        spans: parseInline(heading[2]!),
      });
      continue;
    }

    const bullet = /^[-*]\s+(.*)$/.exec(trimmed);
    if (bullet) {
      flushPara();
      bullets ??= [];
      bullets.push(parseInline(bullet[1]!));
      continue;
    }

    if (trimmed === '') {
      flushPara();
      flushBullets();
      continue;
    }

    flushBullets();
    para.push(trimmed);
  }
  flushPara();
  flushBullets();
  return blocks;
}

/** One card of a tip: a character's line, and the Kurdish examples under it with what each means. */
export interface TipCard {
  who: CharacterId;
  says: Span[];
  examples: TipExample[];
}

export interface TipExample {
  /** the example's Kurdish, its marked part apart */
  kurdish: Span[];
  /** what it means, in the note's language */
  meaning: Span[];
}

const SPEAKER = new Map<string, CharacterId>(CHARACTER_IDS.map((id) => [`${CHARACTER_NAMES[id]}:`, id]));

/** Who a paragraph is said by, when it opens with a character's name in bold ("**Hevalo:** …"). */
function speakerOf(spans: readonly Span[]): CharacterId | undefined {
  const first = spans[0];
  return first?.bold && !first.mark ? SPEAKER.get(first.text.trim()) : undefined;
}

/** Leading spaces off the first span of a run, and the span dropped if nothing is left. */
function trimStart(spans: Span[]): Span[] {
  const [first, ...rest] = spans;
  if (!first) return [];
  const text = first.text.replace(/^\s+/, '');
  return text ? [{ ...first, text }, ...rest] : rest;
}

/**
 * A note written as the characters' cards, or null when it is not one: each card opens with a paragraph said by a
 * character ("**Hevalo:** …"), and a list under it gives examples, each its Kurdish in bold and then what it means.
 * Anything else in the note makes it an ordinary note, drawn as written.
 */
export function parseTip(md: string): TipCard[] | null {
  const cards: TipCard[] = [];
  for (const block of parseMarkdown(md)) {
    const card = cards[cards.length - 1];
    if (block.type === 'paragraph') {
      const who = speakerOf(block.spans);
      if (!who) return null;
      cards.push({ who, says: trimStart(block.spans.slice(1)), examples: [] });
    } else if (block.type === 'bullets' && card && card.examples.length === 0) {
      for (const item of block.items) {
        const cut = item.findIndex((s) => !s.bold);
        const kurdish = cut === -1 ? item : item.slice(0, cut);
        if (kurdish.length === 0) return null;
        card.examples.push({ kurdish, meaning: cut === -1 ? [] : trimStart(item.slice(cut)) });
      }
    } else {
      return null;
    }
  }
  return cards.length > 0 ? cards : null;
}
