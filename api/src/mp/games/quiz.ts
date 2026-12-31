import type pg from 'pg';
import { z } from 'zod';
import {
  QUIZ_DEFAULT_QUESTIONS,
  QUIZ_MIN_PLAYERS,
  QUIZ_MIN_WORDS,
  QUIZ_OPTIONS,
  QUIZ_QUESTION_COUNTS,
  QUIZ_SEATS_PLUS,
  quizDeck,
  quizPlayerSeats,
  quizProverbCount,
  quizRules,
  quizWordUsable,
  type QuizBoard,
  type QuizMove,
  type QuizOutcome,
  type QuizProverb,
  type QuizQuestionCount,
  type QuizSettings,
  type QuizState,
  type QuizWord,
  foldForDialect,
  gameWords,
} from '@kurda/shared';
import { isPremiumActive, premiumUntilSql } from '../../cosmetics/access.js';
import { drawFor } from '../../games/draw.js';
import { TrustedSources, itemKey } from '../../games/sources.js';
import { gapDecoys, gapWords, proverbGap } from '../../lore/proverb-round.js';
import { publishedProverbs } from '../../lore/proverbs.js';
import { AppError } from '../../plugins/errors.js';
import type { GameModule, LobbyChoices } from '../module.js';
import { markTableSeen, tableSeen } from '../table-seen.js';

/**
 * Şeva Pirsan, the quiz night, on the server (shared/src/games/quiz/rules.ts). The host presents and never answers,
 * unless they choose to play along; everyone else answers on their own phone. Questions are dealt at the start from approved Kurdish only: the words of
 * published lessons and approved word cards (`wordsOf`), and the Stories' proverbs with a
 * word taken out (`proverbsOf`). Nothing is typed.
 *
 * A room seats QUIZ_SEATS_PLUS players when its host is a Hevalo+ member and QUIZ_SEATS_FREE otherwise, decided here
 * from the host's membership when the room is made (`roomSize`); a bigger room asked for by a free host is made at the
 * free size. Its podium pays (`podium`); like every chat-free game, a friends room takes the host's family (play/access.ts).
 */

/** The room's record of the words it was asked (`game_seen`). */
const QUIZ_SEEN = 'quiz';

type Executor = Pick<pg.Pool, 'query'>;

const questions = z.custom<QuizQuestionCount>((v) => (QUIZ_QUESTION_COUNTS as readonly unknown[]).includes(v), {
  message: `one of ${QUIZ_QUESTION_COUNTS.join(', ')}`,
});

const lobbySchema = z
  .object({
    dialect: z.enum(['kmr', 'ckb']).default('kmr'),
    questions: questions.default(QUIZ_DEFAULT_QUESTIONS),
    // the players the host would seat, a presenting host left out; the host's membership caps it (`roomSize`)
    players: z.number().int().min(QUIZ_MIN_PLAYERS).max(QUIZ_SEATS_PLUS).optional(),
    access: z.enum(['friends', 'open']).default('friends'),
    // a night's host presents unless they choose to play along
    hostPlays: z.boolean().default(false),
  })
  .transform(
    (s): LobbyChoices<QuizSettings> => ({
      settings: { dialect: s.dialect, questions: s.questions },
      dialect: s.dialect,
      maxPlayers: s.players ?? QUIZ_SEATS_PLUS,
      access: s.access,
      hostPlays: s.hostPlays,
    }),
  );

const moveSchema = z.union([
  z.object({ choice: z.number().int().min(0).max(QUIZ_OPTIONS - 1) }),
  z.object({ done: z.enum(['question', 'reveal']), index: z.number().int().min(0).max(100) }),
]);
type RawMove = z.infer<typeof moveSchema>;

/**
 * The approved words a night can be dealt from in a dialect: the words lessons teach, and the approved word
 * cards, whose categories let a question's wrong options be the same sort of thing as its word and whose meanings fill
 * in the languages a lesson left out.
 */
async function wordsOf(db: Executor, dialect: 'kmr' | 'ckb'): Promise<QuizWord[]> {
  const sources = new TrustedSources(db);
  const [vocabulary, cards] = await Promise.all([sources.vocabulary(dialect), sources.content('word_card', dialect)]);
  const byKey = new Map<string, QuizWord>(vocabulary.filter((w) => !w.storyOnly).map((w) => [w.key, w]));
  for (const { payload, level } of cards) {
    const words = gameWords(payload.word);
    if (words.length !== 1) continue;
    const key = itemKey('w', dialect, foldForDialect(words[0]!, dialect));
    const had = byKey.get(key);
    byKey.set(key, had ? { ...had, meanings: { ...payload.meanings, ...had.meanings }, kind: payload.category, level } : { key, ku: words[0]!, meanings: payload.meanings, kind: payload.category, level });
  }
  return [...byKey.values()].filter(quizWordUsable);
}

/** `count` approved proverbs to finish, those the room has not met for longest first. */
async function proverbsOf(db: Executor, dialect: 'kmr' | 'ckb', count: number, seed: string, seenAt: ReadonlyMap<string, number>): Promise<QuizProverb[]> {
  if (count === 0) return [];
  const all = await publishedProverbs(db, { dialect });
  const words = gapWords(all);
  const draw = drawFor(`${seed}:quiz-proverbs`);
  const key = (slug: string): string => `proverb:${slug}`;
  const order = draw.shuffle(all).sort((a, b) => (seenAt.get(key(a.payload.slug)) ?? 0) - (seenAt.get(key(b.payload.slug)) ?? 0));
  const out: QuizProverb[] = [];
  for (const p of order) {
    if (out.length === count) break;
    const gap = proverbGap(p.payload.text);
    const others = gap ? gapDecoys(p, gap, words, QUIZ_OPTIONS - 1, draw) : null;
    if (!gap || !others) continue;
    const meaning = Object.fromEntries(Object.entries(p.translations).map(([locale, t]) => [locale, t.translation]));
    out.push({ key: key(p.payload.slug), text: p.payload.text, before: gap.before, word: gap.word, after: gap.after, others, meaning });
  }
  return out;
}

/** The languages the players read the app in. */
async function localesOf(db: Executor, players: readonly string[]): Promise<string[]> {
  const res = await db.query<{ locale: string }>(`SELECT DISTINCT locale FROM users WHERE id = ANY($1::uuid[])`, [players]);
  return res.rows.map((r) => r.locale);
}

/** Whether this account is a Hevalo+ member now, by its own plan, a store subscription or a family plan. */
export async function hostIsMember(db: Executor, hostId: string, now: Date = new Date()): Promise<boolean> {
  const row = await db.query<{ until: Date | null }>(`SELECT ${premiumUntilSql('u')} AS until FROM users u WHERE u.id = $1`, [hostId]);
  return isPremiumActive(row.rows[0]?.until ?? null, now);
}

export const quizModule: GameModule<QuizState, QuizMove, QuizSettings, QuizBoard, QuizOutcome, RawMove> = {
  game: 'quiz',
  rules: quizRules,
  lobbySchema,
  moveSchema,
  minPlayers: QUIZ_MIN_PLAYERS,
  maxPlayers: QUIZ_SEATS_PLUS,
  teams: 0,
  presents: true,
  xpSource: 'game_quiz_place',
  podium: true,

  async roomSize(db, hostId, requested) {
    return Math.min(requested, quizPlayerSeats(await hostIsMember(db, hostId)));
  },

  summary(dialect) {
    return { dialect: dialect === 'kmr' ? 'kurmanci' : 'sorani' };
  },

  publicSettings(settings) {
    return { dialect: settings.dialect, questions: settings.questions };
  },

  /** The night's questions, drawn with the game's seed; a dialect without enough approved words refuses the start. */
  async deal(db, settings, { dialect, seed, players }) {
    const [words, seenAt, locales] = [await wordsOf(db, dialect), await tableSeen(db, players, QUIZ_SEEN), await localesOf(db, players)];
    const proverbs = await proverbsOf(db, dialect, quizProverbCount(settings.questions), seed, seenAt);
    const dealt = quizDeck(words, settings.questions, seed, { seenAt, locales, proverbs });
    if (!dealt) throw new AppError('GAME_UNAVAILABLE', 409, 'there are not enough approved words for this many questions yet');
    await markTableSeen(db, players, QUIZ_SEEN, dealt.met);
    return { ...settings, deck: dealt.questions };
  },

  async prepare(_db, _state, _seat, { raw }) {
    return { move: raw, text: null };
  },

  async availability(db, dialect) {
    return { group: (await wordsOf(db, dialect)).length >= QUIZ_MIN_WORDS, solo: false };
  },
};
