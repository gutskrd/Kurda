/**
 * Which learning games can be played, per variety and level: each game's approved content against its minimum (GET
 * /games/availability and the admin readiness view).
 *
 * Counted only from what a game may show (the trusted readers and published `game_content` rows), so a game is never
 * offered on drafts. A game whose content has no levels (recordings, the dictionary) counts the same pool at every
 * level. Everybody's phone asks and counting takes seconds, so nobody waits for it: the last answer is given at once and
 * counted again behind it, and a publish drops it.
 */
import type pg from 'pg';
import {
  GAME_CONTENT_KINDS,
  GAME_DIALECTS,
  GAME_LEVELS,
  LEARN_GAMES,
  MULTI_GAMES,
  WHO_AM_I_MIN_TEMPLATES,
  availableDifficulties,
  quizWordUsable,
  type GameAvailability,
  type GameContentKind,
  type GameDialect,
  type GameDifficulty,
  type GameLevel,
  type GamesAvailability,
  type LearnGameId,
} from '@kurda/shared';
import type { Cache } from '../cache/cache.js';
import type { BuildSentenceGame } from './build-sentence.js';
import { bustGamePools, type TrustedSources } from './sources.js';

const CACHE_DOMAIN = 'games-availability';
/** Kept for weeks: after a day on which nobody played, the next person should not wait for the count either. */
export const AVAILABILITY_KEPT = { freshSeconds: 5 * 60, keptSeconds: 30 * 24 * 60 * 60 } as const;
/** Where the table games' own answers are kept (mp/service.ts), one per game and variety. */
export const TABLE_AVAILABILITY = 'mp-availability';

type Levels = Record<GameLevel, number>;

const zero = (): Levels => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
const flat = (n: number): Levels => ({ 1: n, 2: n, 3: n, 4: n, 5: n });

/** The kind of row whose count is a game's count, for the games made of their own rows. */
const MAIN_KIND: Partial<Record<LearnGameId, GameContentKind>> = {
  detective: 'case_file',
  impostor: 'word_card',
  'cloud-flight': 'word_card',
  'who-am-i': 'identity',
};

/** Content without levels: these count one pool at every level. */
const UNLEVELLED: ReadonlySet<LearnGameId> = new Set(['hear-it', 'last-letter', 'quiz']);

/** Question templates Who Am I? needs before an identity is any use. */
const WHO_AM_I_TEMPLATES = WHO_AM_I_MIN_TEMPLATES;

/**
 * The count of a game whose playable content is no plain count of rows: The Memory Thief counts passages with enough
 * words to take, Hear It, Find It the recordings each rung can ask about, Last Letter the words a chain can check.
 * `difficulties`, when given, says which difficulties a round can be made at; otherwise they follow from the levels.
 */
export interface GameCounter {
  count(dialect: GameDialect): Promise<{ levels: Levels; difficulties?: GameDifficulty[] }>;
}
export type GameCounters = Record<'memory-thief' | 'hear-it' | 'last-letter', GameCounter>;

export class GameAvailabilityService {
  constructor(
    private readonly db: Pick<pg.Pool, 'query'>,
    private readonly sources: TrustedSources,
    private readonly sentences: BuildSentenceGame,
    private readonly counters: GameCounters,
    private readonly cache: Cache | null = null,
  ) {}

  async forDialect(dialect: GameDialect): Promise<GamesAvailability> {
    const load = () => this.count(dialect);
    return this.cache ? this.cache.withKept(CACHE_DOMAIN, dialect, AVAILABILITY_KEPT, load) : load();
  }

  private async count(dialect: GameDialect): Promise<GamesAvailability> {
    const [rows, sentences, vocabulary] = await Promise.all([
      this.db.query<{ kind: string; level: number; n: number }>(
        // only the kinds a game is made of today: rows written for a game that is gone are not counted for anything
        `SELECT kind, level, count(*)::int AS n FROM game_content
          WHERE dialect = $1 AND status = 'published' AND review_status = 'approved' AND kind = ANY($2)
          GROUP BY kind, level`,
        [dialect, [...GAME_CONTENT_KINDS]],
      ),
      this.sentences.levels(dialect),
      this.sources.vocabulary(dialect),
    ]);
    const own = new Map<string, Awaited<ReturnType<GameCounter['count']>>>();
    // One after another: together they would hold every connection while other people's requests wait.
    for (const [id, counter] of Object.entries(this.counters)) own.set(id, await counter.count(dialect));
    const byKind = new Map<string, Levels>();
    for (const r of rows.rows) {
      const levels = byKind.get(r.kind) ?? zero();
      if ((GAME_LEVELS as readonly number[]).includes(r.level)) levels[r.level as GameLevel] += r.n;
      byKind.set(r.kind, levels);
    }
    const total = (kind: GameContentKind) => GAME_LEVELS.reduce((sum, l) => sum + (byKind.get(kind)?.[l] ?? 0), 0);

    const levelsOf = (id: LearnGameId): Levels => {
      switch (id) {
        case 'build-sentence':
          return sentences;
        case 'who-am-i':
          return total('question_template') >= WHO_AM_I_TEMPLATES ? (byKind.get('identity') ?? zero()) : zero();
        case 'quiz':
          // the words a question can be made of: the word cards, or the words lessons teach where those are more
          return flat(Math.max(total('word_card'), vocabulary.filter((w) => !w.storyOnly && quizWordUsable(w)).length));
        default: {
          const kind = MAIN_KIND[id];
          return kind ? (byKind.get(kind) ?? zero()) : zero();
        }
      }
    };

    const games: GameAvailability[] = LEARN_GAMES.filter((g) => g.dialects.includes(dialect)).map((g) => {
      const counted = own.get(g.id);
      const levels = counted?.levels ?? levelsOf(g.id);
      const levelled = !UNLEVELLED.has(g.id);
      const difficulties = counted?.difficulties ?? availableDifficulties(levels, g.minimum, levelled);
      return { id: g.id, levels, levelled, minimum: g.minimum, difficulties, available: difficulties.length > 0 };
    });
    return { dialect, games };
  }
}

/** Count again on the next ask: something was published or taken down. */
/** Forgets everything the games are made of and offered with: called after any of it was published, corrected or taken down. */
export async function bustGames(cache: Cache | null | undefined): Promise<void> {
  if (!cache) return;
  const tables = MULTI_GAMES.flatMap((game) => GAME_DIALECTS.map((dialect) => cache.del(TABLE_AVAILABILITY, `${game}:${dialect}`)));
  await Promise.all([bustGamePools(cache), bustAvailability(cache), ...tables]);
}

export async function bustAvailability(cache: Cache | null | undefined): Promise<void> {
  if (!cache) return;
  await Promise.all([cache.del(CACHE_DOMAIN, 'kmr'), cache.del(CACHE_DOMAIN, 'ckb')]);
}
