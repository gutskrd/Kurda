/**
 * A short round on the Stories' proverbs, made, kept and paid like any solo game (games/solo.ts):
 *
 *   meaning   — a Kurdish proverb and three meanings to choose from
 *   situation — a short scene and three Kurdish proverbs to choose the fitting one
 *   complete  — a Kurdish proverb missing its last word, and three words to finish it
 *
 * Five items from different published proverbs of the variety, least recently seen first (`game_seen`). Wrong
 * options are other proverbs', preferably sharing no theme, so two sayings about patience never both fit. A round is
 * in one language: the interface language when at least five proverbs are translated into it, else English, so no
 * option stands out. Whoever reads the app in the proverbs' own Kurdish plays in it, with the meaning and the scene
 * each proverb has there (`meaningKu`, `exampleKu`).
 *
 * A scene is the translation's own; where it quotes the proverb, the quote becomes …, matched ignoring Arabic short
 * vowels, the stretching mark and punctuation. Completion is all Kurdish, so Kurdish-interface learners get a round in
 * their language: the word removed is the last of three letters or more, and the other options are other proverbs'
 * missing words, nearest in final letter and length, never one that would make a variant of the proverb. The
 * correction is in the learner's language where there is one, else English.
 *
 * Answers stay on the server; items go without their answer or, in a scene, the proverb. Pay follows the solo rules
 * with this round's own `rules`: no XP, and the streak and daily goal when at least half was right first time.
 * Reading a proverb pays nothing.
 */
import type pg from 'pg';
import { z } from 'zod';
import {
  GAME_DIALECTS,
  PROVERB_ROUND_GAMES,
  PROVERB_ROUND_ITEMS,
  PROVERB_ROUND_OPTIONS,
  foldForDialect,
  isAppLocale,
  originalLocale,
  proverbJudge,
  type AppLocale,
  type GameDialect,
  type ProverbRoundAnswer,
  type ProverbRoundCorrection,
  type ProverbRoundGame,
  type ProverbRoundHint,
  type ProverbRoundItemView,
  type ProverbRoundMode,
} from '@kurda/shared';
import { drawFor, type Draw } from '../games/draw.js';
import { freshestFirst, seenFor } from '../games/seen.js';
import type { RoundAsk, SoloEngine, SoloRules, StoredItem } from '../games/solo.js';
import { publishedProverbs, type Proverb } from './proverbs.js';

/** An item as the server keeps it: what is shown, its options, and which one is right. */
interface ProverbItem extends StoredItem {
  mode: ProverbRoundMode;
  dialect: GameDialect;
  locale: AppLocale;
  slug: string;
  text: string;
  /** the proverb (meaning), the scene (situation), or the proverb with its gap (complete) */
  prompt: string;
  /** a proverb to finish: what stands before and after its gap */
  before?: string;
  after?: string;
  options: string[];
  answer: number;
  translation: string;
  meaning: string;
}

const answerSchema = z.object({ choice: z.number().int().min(0).max(PROVERB_ROUND_OPTIONS - 1) });

/** The fallback language every proverb is first translated into. */
const FALLBACK: AppLocale = 'en';

/** What a proverb says in one language: a rendering (empty in its own Kurdish), its meaning, and a scene without it. */
interface Telling {
  locale: AppLocale;
  translation: string;
  meaning: string;
  scene: string;
}

function tellingOf(p: Proverb, locale: AppLocale): Telling | null {
  if (locale === originalLocale(p.dialect)) {
    const { meaningKu, exampleKu, text } = p.payload;
    return meaningKu ? { locale, translation: '', meaning: meaningKu, scene: sceneWithout(exampleKu, text) } : null;
  }
  const t = p.translations[locale];
  return t ? { locale, translation: t.translation, meaning: t.meaning, scene: sceneWithout(t.example, t.translation) } : null;
}

/** Text compared as a reader would: case and spacing aside. */
const plainKey = (s: string): string => s.normalize('NFC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();

/** Arabic short vowels, dagger alef and stretching mark, written inconsistently. */
const ARABIC_MARKS = /[\u064B-\u065F\u0670\u0640]/u;
/** Marks that end or break up a sentence, compared as nothing. */
const PUNCTUATION = /[\p{P}\p{S}]/u;

/** A text as a reader compares it, with where each of its characters came from in the original. */
function readerKey(text: string): { key: string; at: number[] } {
  let key = '';
  const at: number[] = [];
  const chars = Array.from(text.normalize('NFC'));
  let offset = 0;
  let space = false;
  for (const ch of chars) {
    const here = offset;
    offset += ch.length;
    if (ARABIC_MARKS.test(ch) || PUNCTUATION.test(ch)) continue;
    if (/\s/u.test(ch)) {
      space = key.length > 0;
      continue;
    }
    if (space) {
      key += ' ';
      at.push(here);
      space = false;
    }
    for (const unit of ch.toLocaleLowerCase()) {
      key += unit;
      at.push(here);
    }
  }
  return { key, at };
}

/** The scene with the proverb's rendering removed wherever quoted, compared by `readerKey` and cut as written. */
export function sceneWithout(scene: string, rendering: string): string {
  const needle = readerKey(rendering).key.trim();
  if (needle.length < 4) return scene;
  const original = scene.normalize('NFC');
  const hay = readerKey(original);
  const at = hay.key.indexOf(needle);
  if (at < 0) return scene;
  const start = hay.at[at]!;
  const lastChar = hay.at[at + needle.length - 1]!;
  // the whole of the last character, and any marks written on it
  let end = lastChar + Array.from(original.slice(lastChar))[0]!.length;
  while (end < original.length && ARABIC_MARKS.test(original[end]!)) end++;
  return `${original.slice(0, start)}…${original.slice(end)}`;
}

/** A proverb with a word taken out: what stands before and after it, and the word. */
export interface ProverbGap {
  before: string;
  word: string;
  after: string;
}

/** The shortest word a completion may remove; shorter last words are particles like ye or e. */
const GAP_MIN_LETTERS = 3;

/** Where a proverb is to be finished: its last word of three letters or more, with the text around it. Null when none. */
export function proverbGap(text: string): ProverbGap | null {
  const words = [...text.matchAll(/[\p{L}\p{M}’']+/gu)];
  for (let i = words.length - 1; i >= 0; i--) {
    const m = words[i]!;
    const word = m[0].replace(/[’']+$/u, '');
    if (Array.from(word.replace(/\p{M}/gu, '')).length < GAP_MIN_LETTERS) continue;
    const start = m.index!;
    return { before: text.slice(0, start).trimEnd(), word, after: text.slice(start + word.length) };
  }
  return null;
}

/** Every word a list of proverbs could be missing. */
export function gapWords(proverbs: readonly Proverb[]): string[] {
  return proverbs.flatMap((p) => proverbGap(p.payload.text)?.word ?? []);
}

/**
 * `count` wrong words to offer for a proverb's gap, from other proverbs' missing words: nearest to its own in final
 * letter and length, and never one that would make a variant of the proverb. Null when too few are left.
 */
export function gapDecoys(p: Proverb, gap: ProverbGap, words: readonly string[], count: number, draw: Draw): string[] | null {
  const key = (w: string) => foldForDialect(w, p.dialect);
  const letters = (w: string) => Array.from(key(w)).length;
  const lastOf = (w: string) => Array.from(key(w)).at(-1);
  // a word that turns this proverb into one of its own variants would be right too
  const variants = new Set((p.payload.variants ?? []).filter((v) => v.dialect === p.dialect).map((v) => key(v.text)));
  const taken = new Set([key(gap.word)]);
  const candidates: string[] = [];
  for (const w of words) {
    if (taken.has(key(w)) || variants.has(key(`${gap.before} ${w}${gap.after}`))) continue;
    taken.add(key(w));
    candidates.push(w);
  }
  const rank = (w: string) => (lastOf(w) === lastOf(gap.word) ? 0 : 2) + (letters(w) === letters(gap.word) ? 0 : 1);
  const picked = draw
    .shuffle(candidates)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, count);
  return picked.length < count ? null : picked;
}

export class ProverbRound implements SoloEngine<ProverbItem, ProverbRoundItemView, ProverbRoundAnswer, ProverbRoundHint, ProverbRoundCorrection> {
  readonly game: ProverbRoundGame;
  readonly answer = answerSchema;
  /** not one of the registry's games: played in both varieties, and paying no XP */
  readonly rules: SoloRules = { dialects: GAME_DIALECTS, source: null };

  constructor(private readonly mode: ProverbRoundMode) {
    this.game = PROVERB_ROUND_GAMES[mode];
  }

  async build(ask: RoundAsk, db: Pick<pg.Pool, 'query'>): Promise<{ items: ProverbItem[]; meta: Record<string, unknown> } | null> {
    if (this.mode === 'complete') return this.buildComplete(ask, db);
    const [proverbs, seen, user] = await Promise.all([
      publishedProverbs(db, { dialect: ask.dialect }),
      seenFor(db, ask.userId, this.game),
      db.query<{ locale: string | null }>(`SELECT locale FROM users WHERE id = $1`, [ask.userId]),
    ]);
    const wanted = user.rows[0]?.locale;
    const enough = (locale: AppLocale) => proverbs.filter((p) => tellingOf(p, locale)).length >= Math.max(PROVERB_ROUND_ITEMS, PROVERB_ROUND_OPTIONS);
    const locale = isAppLocale(wanted) && enough(wanted) ? wanted : enough(FALLBACK) ? FALLBACK : null;
    if (!locale) return null;
    const pool = proverbs.filter((p) => tellingOf(p, locale));

    const draw = drawFor(`${ask.seed}:proverbs`);
    const ordered = freshestFirst(
      draw.shuffle(pool).map((p) => ({ key: p.id, p })),
      seen,
    );
    const items = ordered.slice(0, PROVERB_ROUND_ITEMS).map(({ p }, i) => this.item(p, pool, locale, `${ask.seed}:${i}`, seen.get(p.id)?.recent === true));
    if (items.some((it) => it === null)) return null;
    return { items: items as ProverbItem[], meta: { mode: this.mode, locale } };
  }

  /** A completion round: five proverbs, each with a word to remove and two near words to offer. */
  private async buildComplete(ask: RoundAsk, db: Pick<pg.Pool, 'query'>): Promise<{ items: ProverbItem[]; meta: Record<string, unknown> } | null> {
    const [proverbs, seen, user] = await Promise.all([
      publishedProverbs(db, { dialect: ask.dialect }),
      seenFor(db, ask.userId, this.game),
      db.query<{ locale: string | null }>(`SELECT locale FROM users WHERE id = $1`, [ask.userId]),
    ]);
    const wanted = user.rows[0]?.locale;
    const locale: AppLocale = isAppLocale(wanted) ? wanted : FALLBACK;
    const gaps = new Map(proverbs.map((p) => [p.id, proverbGap(p.payload.text)] as const));
    const words = gapWords(proverbs);
    const draw = drawFor(`${ask.seed}:proverbs`);
    const ordered = freshestFirst(
      draw.shuffle(proverbs).map((p) => ({ key: p.id, p })),
      seen,
    );
    const items: ProverbItem[] = [];
    for (const { p } of ordered) {
      if (items.length === PROVERB_ROUND_ITEMS) break;
      const gap = gaps.get(p.id);
      if (!gap) continue;
      const item = this.completeItem(p, gap, words, locale, `${ask.seed}:${items.length}`, seen.get(p.id)?.recent === true);
      if (item) items.push(item);
    }
    if (items.length < PROVERB_ROUND_ITEMS) return null;
    return { items, meta: { mode: this.mode, locale } };
  }

  /** One completion item: its word and the two nearest other proverbs' words, in a drawn order. */
  private completeItem(p: Proverb, gap: ProverbGap, words: readonly string[], locale: AppLocale, seed: string, repeat: boolean): ProverbItem | null {
    const draw = drawFor(`${seed}:options`);
    const picked = gapDecoys(p, gap, words, PROVERB_ROUND_OPTIONS - 1, draw);
    if (!picked) return null;
    const options = draw.shuffle([gap.word, ...picked]);
    const t = tellingOf(p, locale) ?? tellingOf(p, FALLBACK);
    return {
      key: p.id,
      level: p.level,
      repeat,
      mode: this.mode,
      dialect: p.dialect,
      locale: t?.locale ?? FALLBACK,
      slug: p.payload.slug,
      text: p.payload.text,
      prompt: `${gap.before} …${gap.after}`,
      before: gap.before,
      after: gap.after,
      options,
      answer: options.indexOf(gap.word),
      translation: t?.translation ?? '',
      meaning: t?.meaning ?? '',
    };
  }

  /** One item: the proverb, two other proverbs' options beside its own, in a drawn order. */
  private item(p: Proverb, pool: readonly Proverb[], locale: AppLocale, seed: string, repeat: boolean): ProverbItem | null {
    const t = tellingOf(p, locale)!;
    const optionOf = (q: Proverb): string => (this.mode === 'meaning' ? tellingOf(q, locale)!.meaning : q.payload.text);
    const own = optionOf(p);
    const themes = new Set(p.payload.themes);
    const draw = drawFor(`${seed}:options`);
    const others = pool.filter((q) => q.id !== p.id && plainKey(optionOf(q)) !== plainKey(own));
    // proverbs about something else first, so the right one is the only one that fits
    const apart = others.filter((q) => !q.payload.themes.some((th) => themes.has(th)));
    const near = others.filter((q) => q.payload.themes.some((th) => themes.has(th)));
    const picked: string[] = [];
    for (const q of [...draw.shuffle(apart), ...draw.shuffle(near)]) {
      const option = optionOf(q);
      if (picked.some((o) => plainKey(o) === plainKey(option))) continue;
      picked.push(option);
      if (picked.length === PROVERB_ROUND_OPTIONS - 1) break;
    }
    if (picked.length < PROVERB_ROUND_OPTIONS - 1) return null;
    const options = draw.shuffle([own, ...picked]);
    return {
      key: p.id,
      level: p.level,
      repeat,
      mode: this.mode,
      dialect: p.dialect,
      locale,
      slug: p.payload.slug,
      text: p.payload.text,
      prompt: this.mode === 'meaning' ? p.payload.text : t.scene,
      options,
      answer: options.indexOf(own),
      translation: t.translation,
      meaning: t.meaning,
    };
  }

  view(item: ProverbItem, index: number): ProverbRoundItemView {
    if (item.mode === 'complete') {
      return {
        index,
        mode: 'complete',
        dialect: item.dialect,
        proverb: item.prompt,
        before: item.before ?? '',
        after: item.after ?? '',
        locale: item.locale,
        options: item.options,
      };
    }
    return item.mode === 'meaning'
      ? { index, mode: 'meaning', dialect: item.dialect, proverb: item.prompt, locale: item.locale, options: item.options }
      : { index, mode: 'situation', dialect: item.dialect, scene: item.prompt, locale: item.locale, options: item.options };
  }

  readonly grade = proverbJudge.grade;
  readonly hint = proverbJudge.hint;
  readonly correction = proverbJudge.correction;
  readonly why = proverbJudge.why;
}
