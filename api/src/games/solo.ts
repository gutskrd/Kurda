/**
 * The solo round shared by every learning game played alone, made like practice sessions: the server makes the round,
 * keeps the answers, checks every try and pays once.
 *
 *   POST /games/solo/sessions            make a round: its items, without their answers
 *   GET  /games/solo/sessions/:id        come back to it: the items and how far it got
 *   POST /games/solo/sessions/:id/answers  one try at one item: right or not, a hint or the correction
 *   PUT  /games/solo/sessions/:id/tries    tries the app judged itself, sent because the round is left before its end
 *   POST /games/solo/sessions/:id/finish   pay it (once), record the learning, say how it went; with the tries the app judged itself
 *   POST /games/solo/sessions/:id/hints    spend a hint, for a game whose rounds have them (Detective)
 *   POST /games/solo/sessions/:id/begin    { index }: what an item shows while it is studied gives way to what it is answered with (The Memory Thief)
 *
 * A game plugs in an engine (`SoloEngine`): how a round is made from its approved pool, how an item looks to the player,
 * how a try is graded, the nudge after a wrong first try and the correction once done. Sessions, tries, expiry,
 * resuming and paying are here, the same for every game.
 *
 * A round can be resumed for SOLO_SESSION_HOURS; after that it takes no answers and pays nothing. Each try is its own
 * row keyed by number, so a resent try is answered the same and counted once; the finish claims the round with one
 * UPDATE, so it pays once.
 *
 * A game whose engine is `shared` has one round a day that is the same for everyone (`roundDay`, UTC): the first round a
 * learner starts at a difficulty that day. Its seed is the day's, so its items, their order and their gaps are the same;
 * later rounds are the learner's own, with what they have not met first. How they do is kept in `game_records`.
 *
 * A learner has at most one open round per game and variety. A new one gives up the open one: expired at once, paid
 * nothing, and its coverage recorded in `game_seen` like a finished round's, so its corrections cannot be read and the
 * same items replayed as unseen. (Detective also carries spent hints into the next round of a case: detective.ts.)
 *
 * An item's view never carries anything derived from its answer (no hash of the sentence, no stable id of a tile's
 * identity); an item is known by its place in the round. An app that asks for a round's `checks` judges each try itself,
 * by the judge the server grades with (`soloJudge`), and sends its tries together, where they are graded again: nobody
 * waits for the connection after a try, and a round costs two requests. Kevok's views say each answer (`told`), to the
 * same end.
 *
 * Most engines are registry games and take their varieties and solo pay from their entries. An engine outside the
 * registry (the Stories' proverbs round, lore/proverb-round.ts) brings those two rules itself (`rules`).
 */
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { z } from 'zod';
import {
  DAY_MS,
  GAME_DIFFICULTIES,
  SHOW_ANSWER,
  SOLO_MAX_ATTEMPTS,
  SOLO_SESSION_HOURS,
  answerXp,
  itemOver,
  learnGame,
  paysAlone,
  roundDay,
  soloJudge,
  type AppLocale,
  type GameDialect,
  type GameDifficulty,
  type LearnGameId,
  type ProverbRoundGame,
  type SoloAnswerResult,
  type SoloItemState,
  type SoloResults,
  type SoloSessionView,
  type SoloStanding,
  type SoloTry,
} from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import type { MilestoneRecorder } from '../achievements/service.js';
import { payRound, type ItemOutcome, type RewardDeps } from './rewards.js';
import { deleteInBatches } from '../db/batches.js';
import { secondsToUtcMidnight, takeDaily, type CounterRedis } from '../limits/counters.js';

/** Rounds one learner may start a day (UTC), every game together: far past a long day's play, short of a loop's. */
export const SOLO_ROUNDS_PER_DAY = 300;

/** What every stored item has, whatever the game: its stable key, its level, and whether it was answered right lately. */
export interface StoredItem {
  key: string;
  level: number;
  /** answered right within GAME_REPEAT_XP_DAYS when the round was made: shown as paying nothing (the finish checks again) */
  repeat?: boolean;
}

/** What a round is made with. */
export interface RoundAsk {
  userId: string;
  dialect: GameDialect;
  difficulty: GameDifficulty;
  /** the language the learner reads meanings in, for a game whose questions depend on it (Kevok) */
  locale?: AppLocale;
  /** shuffles are seeded with it, so the round is the same however often it is read */
  seed: string;
  /** the shared round of a day, by the days since 1970: picked by the day alone, never by what this learner has met */
  day?: number;
}

/** What a round can be made of: a registry game, or a round of the Stories' proverbs. */
export type SoloGameId = LearnGameId | ProverbRoundGame;

/** What a registry game's entry says of its rounds, and an engine outside the registry says itself. */
export interface SoloRules {
  dialects: readonly GameDialect[];
  /** the XP ledger source a round pays from; null for a round that pays no XP */
  source: string | null;
}

/** A game's rules for a solo round. */
export interface SoloEngine<Item extends StoredItem, View, Answer, Hint, Correction> {
  game: SoloGameId;
  /** for an engine that is not a registry game: its varieties and what it pays (a registry game's come from its entry) */
  rules?: SoloRules;
  /** has a round a day that is the same for everyone (`RoundAsk.day`) */
  shared?: boolean;
  /** its view says each answer, and its tries come with the finish; only for a game that pays no XP */
  told?: boolean;
  /** whether a finished round was won, for the learner's record; without it, when everything was right on the first try */
  won?(states: readonly SoloItemState[]): boolean;
  /** how a try is sent (validated before it is graded) */
  answer: z.ZodType<Answer>;
  /** a round's items and what it decided about the round as a whole; null when there is not enough approved content */
  build(ask: RoundAsk, db: Pick<pg.Pool, 'query'>): Promise<{ items: Item[]; meta: Record<string, unknown> } | null>;
  /** an item as the player is sent it: never its answer, nor anything worked out from it, unless it is `told`; `meta` is what the round decided so far */
  view(item: Item, index: number, meta: Record<string, unknown>): View;
  grade(item: Item, answer: Answer, dialect: GameDialect): boolean;
  /** after a wrong try with one left */
  hint(item: Item, answer: Answer, dialect: GameDialect): Hint;
  /** once the item is done; `last` is the last try, null when there was none */
  correction(item: Item, last: Answer | null, dialect: GameDialect): Correction;
  /** the key of the explanation the apps word */
  why(item: Item): string | null;
  /**
   * What the whole round shares besides its items, as sent to the player, from the round's decisions and progress
   * (Detective's case board). Sent when the round is made and read.
   */
  board?(items: Item[], meta: Record<string, unknown>, states: SoloItemState[]): unknown;
  /**
   * For games whose items are studied before answering (The Memory Thief): the player is ready to answer this item, and
   * its study view gives way for good to its answer view. Returns the round's new `meta`, or null if the item had
   * already begun. An answer begins its item too, so a try is never judged while the study is still shown.
   */
  begin?(round: { items: Item[]; meta: Record<string, unknown> }, index: number): Record<string, unknown> | null;
  /** what a request for a hint may ask for, for a game whose rounds have hints to spend */
  hintAsk?: z.ZodType<unknown>;
  /** Spend one hint on the round as a whole: the round's new `meta`, or an AppError when none is left. */
  spendHint?(round: { items: Item[]; meta: Record<string, unknown>; states: SoloItemState[] }, ask: unknown): Record<string, unknown>;
  /** after the round is paid, inside the same transaction (Build a Sentence moves its ladder) */
  finished?(client: pg.PoolClient, round: { userId: string; dialect: GameDialect; meta: Record<string, unknown>; items: readonly Item[]; results: SoloResults }): Promise<void>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyEngine = SoloEngine<any, any, any, any, any>;

interface SessionRow {
  id: string;
  user_id: string;
  game: SoloGameId;
  dialect: GameDialect;
  difficulty: GameDifficulty;
  items: StoredItem[];
  meta: Record<string, unknown>;
  results: SoloResults | null;
  total_count: number;
  expires_at: Date;
  finished_at: Date | null;
  expired: boolean;
}

interface AnswerRow {
  item_index: number;
  attempt: number;
  answer: unknown;
  correct: boolean;
}

export interface SoloDeps extends RewardDeps {
  milestones?: MilestoneRecorder;
  log?: { warn: (obj: unknown, msg?: string) => void };
  /** where the day's rounds are counted (`SOLO_ROUNDS_PER_DAY`); without it they are not */
  redis?: CounterRedis;
}

/** Where each item stands, from its tries. */
function statesOf(total: number, answers: readonly AnswerRow[]): SoloItemState[] {
  return Array.from({ length: total }, (_, index) => {
    const tries = answers.filter((a) => a.item_index === index).sort((a, b) => a.attempt - b.attempt);
    const correct = tries.some((t) => t.correct);
    return {
      index,
      attempts: tries.length,
      correct,
      firstTry: tries[0]?.correct === true,
      done: tries.some((t) => itemOver(t.correct, t.attempt, t.answer)),
    };
  });
}

/** An answer as its game takes it, or `SHOW_ANSWER` from a player who would rather be shown it. */
function answerIn(engine: AnyEngine, raw: unknown): unknown {
  if (raw === SHOW_ANSWER) return SHOW_ANSWER;
  const parsed = engine.answer.safeParse(raw);
  if (!parsed.success) throw new AppError('BAD_REQUEST', 400, 'that answer is not one this game takes');
  return parsed.data;
}

/** The day of a shared round, as its session and results say it; nothing for a round of the learner's own. */
function dayIn(meta: Record<string, unknown>): { day?: string } {
  return typeof meta.day === 'string' ? { day: meta.day } : {};
}

/** What judging each item needs, for an app that asked for it and a game that has a judge. */
function checksFor(asked: boolean, game: SoloGameId, items: readonly StoredItem[]): { checks?: unknown[] } {
  const judge = asked ? soloJudge(game) : null;
  return judge ? { checks: items.map(judge.check) } : {};
}

export class SoloService {
  private readonly engines = new Map<SoloGameId, AnyEngine>();

  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: SoloDeps,
  ) {}

  register(engine: AnyEngine): void {
    this.engines.set(engine.game, engine);
  }

  /** The games a round can be made of here. */
  games(): SoloGameId[] {
    return [...this.engines.keys()];
  }

  private engine(game: SoloGameId): AnyEngine {
    const engine = this.engines.get(game);
    if (!engine) throw new AppError('GAME_NOT_FOUND', 404, 'no such game to play alone');
    return engine;
  }

  /**
   * Where an engine's rounds are played and what one pays: its registry entry's (only the lessons' exercises pay alone,
   * `paysAlone`) or the engine's own.
   */
  private rules(engine: AnyEngine): SoloRules {
    if (engine.rules) return engine.rules;
    const game = learnGame(engine.game as LearnGameId);
    return { dialects: game.dialects, source: paysAlone(game.id) ? game.xpSources[0]! : null };
  }

  /**
   * Give up every round of this game and variety the learner left open: each is expired and marked given up, and its
   * items go into `game_seen` like a finished round's (`recordSeen`). One statement; the UPDATE's row locks make
   * concurrent calls give a round up once.
   */
  private async replaceOpen(db: Pick<pg.Pool, 'query'>, userId: string, game: SoloGameId, dialect: GameDialect): Promise<void> {
    await db.query(
      `WITH gone AS (
         UPDATE game_sessions SET expires_at = now(), meta = meta || '{"abandoned": true}'::jsonb
          WHERE user_id = $1 AND game = $2 AND dialect = $3 AND finished_at IS NULL AND expires_at > now()
          RETURNING id, items
       ), tried AS (
         SELECT g.items -> a.item_index::int ->> 'key' AS key, bool_or(a.correct) AS correct
           FROM gone g JOIN game_session_answers a ON a.session_id = g.id
          GROUP BY 1
       )
       INSERT INTO game_seen (user_id, game, item_key, attempts, correct, last_seen_at, last_correct_at)
       SELECT $1::uuid, $2::text, t.key, 1, CASE WHEN t.correct THEN 1 ELSE 0 END, now(), CASE WHEN t.correct THEN now() END
         FROM tried t WHERE t.key IS NOT NULL
       ON CONFLICT (user_id, game, item_key) DO UPDATE SET
         attempts = game_seen.attempts + 1,
         correct = game_seen.correct + EXCLUDED.correct,
         last_seen_at = EXCLUDED.last_seen_at,
         last_correct_at = COALESCE(EXCLUDED.last_correct_at, game_seen.last_correct_at)`,
      [userId, game, dialect],
    );
  }

  /** The difficulties of a shared game whose round of the day this learner has already been dealt. */
  private async dealtToday(userId: string, game: SoloGameId, dialect: GameDialect, day: string): Promise<GameDifficulty[]> {
    const res = await this.pool.query<{ difficulty: GameDifficulty }>(
      `SELECT DISTINCT difficulty FROM game_sessions
        WHERE user_id = $1 AND game = $2 AND dialect = $3 AND meta->>'day' = $4 AND created_at > now() - interval '2 days'`,
      [userId, game, dialect, day],
    );
    return res.rows.map((r) => r.difficulty);
  }

  /** Where a learner stands in a game before starting: a round to come back to, today's shared rounds and their record. */
  async standing(userId: string, game: SoloGameId, dialect: GameDialect): Promise<SoloStanding> {
    const [id, dealt, records] = await Promise.all([
      this.open(userId, game, dialect),
      this.engines.get(game)?.shared ? this.dealtToday(userId, game, dialect, roundDay(new Date())) : null,
      this.pool.query<{ difficulty: GameDifficulty; best: number; of: number; rounds: number; won: number }>(
        `SELECT difficulty, best, best_of AS of, rounds, won FROM game_records WHERE user_id = $1 AND game = $2 AND dialect = $3`,
        [userId, game, dialect],
      ),
    ]);
    return {
      id,
      today: dealt ? GAME_DIFFICULTIES.filter((d) => !dealt.includes(d)) : [],
      records: Object.fromEntries(records.rows.map(({ difficulty, ...record }) => [difficulty, record])),
    };
  }

  /** A finished round into the learner's record, and how it now stands. Finishes of one learner's game take turns (`payRound`). */
  private async record(client: pg.PoolClient, row: SessionRow, firstTry: number, won: boolean): Promise<NonNullable<SoloResults['record']>> {
    const key = [row.user_id, row.game, row.dialect, row.difficulty];
    const before = await client.query<{ best: number }>(`SELECT best FROM game_records WHERE user_id = $1 AND game = $2 AND dialect = $3 AND difficulty = $4`, key);
    const after = await client.query<{ best: number; of: number; rounds: number; won: number }>(
      `INSERT INTO game_records AS r (user_id, game, dialect, difficulty, best, best_of, rounds, won) VALUES ($1, $2, $3, $4, $5, $6, 1, $7)
       ON CONFLICT (user_id, game, dialect, difficulty) DO UPDATE SET
         best = GREATEST(r.best, EXCLUDED.best),
         best_of = CASE WHEN EXCLUDED.best > r.best THEN EXCLUDED.best_of ELSE r.best_of END,
         rounds = r.rounds + 1, won = r.won + EXCLUDED.won, updated_at = now()
       RETURNING best, best_of AS of, rounds, won`,
      [...key, firstTry, row.total_count, won ? 1 : 0],
    );
    return { ...after.rows[0]!, before: before.rows[0]?.best ?? null };
  }

  private async tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const out = await fn(client);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * A new round of a game, in a variety, at a difficulty, replacing any open round (`replaceOpen`). 409
   * NOT_ENOUGH_CONTENT when there is too little approved content, 429 past the day's `SOLO_ROUNDS_PER_DAY`.
   *
   * The open round is given up before the new one is built, so its coverage already counts as seen; the build runs
   * outside any transaction (reading pools on its own connections), and the insert gives up any round a racing request
   * opened meanwhile.
   */
  async create(
    userId: string,
    game: SoloGameId,
    dialect: GameDialect,
    difficulty: GameDifficulty,
    { locale, checks = false }: { locale?: AppLocale; checks?: boolean } = {},
  ): Promise<SoloSessionView<unknown>> {
    const engine = this.engine(game);
    if (!this.rules(engine).dialects.includes(dialect)) throw new AppError('BAD_REQUEST', 400, 'this game is not played in that variety');
    // before the open round is given up, so a refused round leaves it as it was
    if (!(await takeDaily(this.deps.redis, 'solo-rounds', userId, SOLO_ROUNDS_PER_DAY, this.deps.log))) {
      throw new AppError('RATE_LIMITED', 429, 'too many rounds today; try again tomorrow', { retryAfterSec: secondsToUtcMidnight() });
    }
    await this.replaceOpen(this.pool, userId, game, dialect);
    const id = randomUUID();
    const now = new Date();
    const today = roundDay(now);
    const shared = engine.shared === true && !(await this.dealtToday(userId, game, dialect, today)).includes(difficulty);
    const ask: RoundAsk = shared
      ? { userId, dialect, difficulty, locale, seed: `day:${today}:${game}:${dialect}:${difficulty}`, day: Math.floor(now.getTime() / DAY_MS) }
      : { userId, dialect, difficulty, locale, seed: id };
    const made = await engine.build(ask, this.pool);
    const round = made && shared ? { items: made.items, meta: { ...made.meta, day: today } } : made;
    if (!round || round.items.length === 0) {
      throw new AppError('NOT_ENOUGH_CONTENT', 409, 'there is not enough approved content for this game at this difficulty yet');
    }
    const res = await this.tx(async (client) => {
      // one new round at a time per learner, game and variety: a request racing this one waits here, and gives this round up in turn
      await client.query(`SELECT pg_advisory_xact_lock(hashtextextended('game-round:' || $1 || ':' || $2 || ':' || $3, 0))`, [userId, game, dialect]);
      await this.replaceOpen(client, userId, game, dialect);
      return client.query<{ expires_at: Date }>(
        `INSERT INTO game_sessions (id, user_id, game, dialect, difficulty, items, meta, total_count, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, now() + make_interval(hours => $9))
         RETURNING expires_at`,
        [id, userId, game, dialect, difficulty, JSON.stringify(round.items), JSON.stringify(round.meta), round.items.length, SOLO_SESSION_HOURS],
      );
    });
    const states = statesOf(round.items.length, []);
    return {
      id,
      game,
      dialect,
      difficulty,
      items: round.items.map((item, i) => engine.view(item, i, round.meta)),
      states,
      maxAttempts: SOLO_MAX_ATTEMPTS,
      finished: false,
      expiresAt: res.rows[0]!.expires_at.toISOString(),
      ...dayIn(round.meta),
      ...checksFor(checks, game, round.items),
      ...(engine.board ? { board: engine.board(round.items, round.meta, states) } : {}),
    };
  }

  private async load(db: Pick<pg.Pool, 'query'>, id: string, userId: string, lock = false): Promise<SessionRow> {
    const res = await db.query<SessionRow>(
      `SELECT id, user_id, game, dialect, difficulty, items, meta, results, total_count, expires_at, finished_at, (expires_at <= now()) AS expired
         FROM game_sessions WHERE id = $1 AND user_id = $2 ${lock ? 'FOR UPDATE' : ''}`,
      [id, userId],
    );
    const row = res.rows[0];
    if (!row) throw new AppError('GAME_SESSION_NOT_FOUND', 404, 'no such round');
    return row;
  }

  private async answersOf(db: Pick<pg.Pool, 'query'>, id: string): Promise<AnswerRow[]> {
    const res = await db.query<AnswerRow>(
      `SELECT item_index, attempt, answer, correct FROM game_session_answers WHERE session_id = $1 ORDER BY item_index, attempt`,
      [id],
    );
    return res.rows;
  }

  /**
   * The tries an app judged itself, graded here and written in one statement, answered with every try of the round. One
   * already recorded is taken once, and one after an item's last is passed over, as the app would not have offered it.
   */
  private async recordTries(client: pg.PoolClient, row: SessionRow, tries: readonly SoloTry[]): Promise<AnswerRow[]> {
    const had = await this.answersOf(client, row.id);
    if (tries.length === 0) return had;
    const engine = this.engine(row.game);
    if (!engine.told && !soloJudge(row.game)) throw new AppError('BAD_REQUEST', 400, 'this game takes its tries one by one');
    const taken: AnswerRow[] = [];
    const come = new Map<number, number>();
    for (const { index, attempt, answer } of tries) {
      const item = row.items[index];
      if (!item) throw new AppError('ITEM_NOT_IN_SESSION', 404, 'no such item in this round');
      const given = answerIn(engine, answer);
      const nth = attempt ?? (come.get(index) ?? 0) + 1;
      come.set(index, nth);
      const before = [...had, ...taken].filter((a) => a.item_index === index);
      if (nth !== before.length + 1 || before.some((a) => itemOver(a.correct, a.attempt, a.answer))) continue;
      taken.push({ item_index: index, attempt: nth, answer: given, correct: given !== SHOW_ANSWER && engine.grade(item, given, row.dialect) });
    }
    await client.query(
      `INSERT INTO game_session_answers (session_id, item_index, attempt, answer, correct)
       SELECT $1, t.item_index, t.attempt, COALESCE(t.answer, 'null'::jsonb), t.correct
         FROM jsonb_to_recordset($2::jsonb) AS t(item_index int, attempt int, answer jsonb, correct boolean)`,
      [row.id, JSON.stringify(taken)],
    );
    return [...had, ...taken];
  }

  /** Takes the tries of a round that is left before its end, so that it can be gone on with anywhere. */
  async keep(id: string, userId: string, tries: readonly SoloTry[]): Promise<{ states: SoloItemState[] }> {
    return this.tx(async (client) => {
      const row = await this.load(client, id, userId, true);
      if (row.finished_at) throw new AppError('GAME_SESSION_FINISHED', 409, 'this round is finished');
      if (row.expired) throw new AppError('GAME_SESSION_EXPIRED', 410, 'this round has expired; start a new one');
      const states = statesOf(row.total_count, await this.recordTries(client, row, tries));
      const engine = this.engine(row.game);
      // an answer ends the item's study for good, as asking for its gaps does
      const meta = tries.reduce((so, { index }) => engine.begin?.({ items: row.items, meta: so }, index) ?? so, row.meta);
      await client.query(`UPDATE game_sessions SET correct_count = $2, first_try_count = $3, meta = $4::jsonb WHERE id = $1`, [
        row.id,
        states.filter((s) => s.correct).length,
        states.filter((s) => s.firstTry).length,
        JSON.stringify(meta),
      ]);
      return { states };
    });
  }

  /** A round as it stands, to come back to. */
  async view(id: string, userId: string, { checks = false }: { checks?: boolean } = {}): Promise<SoloSessionView<unknown> & { expired: boolean; results: SoloResults | null }> {
    const row = await this.load(this.pool, id, userId);
    const engine = this.engine(row.game);
    const answers = await this.answersOf(this.pool, row.id);
    const states = statesOf(row.total_count, answers);
    return {
      id: row.id,
      game: row.game,
      dialect: row.dialect,
      difficulty: row.difficulty,
      items: row.items.map((item, i) => engine.view(item, i, row.meta)),
      states,
      maxAttempts: SOLO_MAX_ATTEMPTS,
      finished: row.finished_at !== null,
      expiresAt: row.expires_at.toISOString(),
      expired: row.expired && row.finished_at === null,
      results: row.results,
      ...dayIn(row.meta),
      ...checksFor(checks, row.game, row.items),
      ...(engine.board ? { board: engine.board(row.items, row.meta, states) } : {}),
    };
  }

  /** The newest round of a game in a variety this learner left unfinished and can still come back to. */
  async open(userId: string, game: SoloGameId, dialect: GameDialect): Promise<string | null> {
    const res = await this.pool.query<{ id: string }>(
      `SELECT id FROM game_sessions
        WHERE user_id = $1 AND game = $2 AND dialect = $3 AND finished_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC LIMIT 1`,
      [userId, game, dialect],
    );
    return res.rows[0]?.id ?? null;
  }

  /**
   * One try at one item. `attempt`, when sent, numbers the try: a try already recorded under it is answered again as
   * before, so a retry after a lost response is never a second try.
   */
  async answer(id: string, userId: string, index: number, raw: unknown, attempt?: number): Promise<SoloAnswerResult<unknown, unknown>> {
    return this.tx(async (client) => {
      const row = await this.load(client, id, userId, true);
      if (row.finished_at) throw new AppError('GAME_SESSION_FINISHED', 409, 'this round is finished');
      if (row.expired) throw new AppError('GAME_SESSION_EXPIRED', 410, 'this round has expired; start a new one');
      const engine = this.engine(row.game);
      const item = row.items[index];
      if (!item) throw new AppError('ITEM_NOT_IN_SESSION', 404, 'no such item in this round');
      const given = answerIn(engine, raw);
      const tries = (await this.answersOf(client, row.id)).filter((a) => a.item_index === index);
      // an answer ends the item's study for good, as asking for its gaps does
      const begun = engine.begin?.({ items: row.items, meta: row.meta }, index) ?? null;
      if (begun) await client.query(`UPDATE game_sessions SET meta = $2::jsonb WHERE id = $1`, [row.id, JSON.stringify(begun)]);

      const respond = (n: number, correct: boolean, last: unknown): SoloAnswerResult<unknown, unknown> => {
        const firstTry = correct && n === 1;
        const done = itemOver(correct, n, last);
        return {
          index,
          attempt: n,
          correct,
          firstTry,
          done,
          shown: last === SHOW_ANSWER,
          hint: !done ? engine.hint(item, last, row.dialect) : null,
          correction: done ? engine.correction(item, last, row.dialect) : null,
          why: done ? engine.why(item) : null,
          // what it would pay, before the finish checks the repeat window again and that the round was learning; nothing in a game that pays none
          xp: this.rules(engine).source !== null ? answerXp(item.level, { correct, firstTry, repeat: item.repeat === true }) : 0,
          repeat: item.repeat === true,
        };
      };

      if (attempt !== undefined) {
        const earlier = tries.find((t) => t.attempt === attempt);
        if (earlier) return respond(earlier.attempt, earlier.correct, earlier.answer);
      }
      if (tries.some((t) => itemOver(t.correct, t.attempt, t.answer))) {
        throw new AppError('ITEM_DONE', 409, 'this item has had its tries');
      }
      const n = tries.length + 1;
      if (attempt !== undefined && attempt !== n) throw new AppError('BAD_REQUEST', 400, `this is try ${n} at this item`);
      const correct = given !== SHOW_ANSWER && engine.grade(item, given, row.dialect);
      await client.query(
        `INSERT INTO game_session_answers (session_id, item_index, attempt, answer, correct) VALUES ($1, $2, $3, $4::jsonb, $5)`,
        [row.id, index, n, JSON.stringify(given), correct],
      );
      if (correct) {
        await client.query(
          `UPDATE game_sessions SET correct_count = correct_count + 1, first_try_count = first_try_count + $2 WHERE id = $1`,
          [row.id, n === 1 ? 1 : 0],
        );
      }
      return respond(n, correct, given);
    });
  }

  /**
   * The player is ready to answer a studied item: its study view gives way for good to its answer view (The Memory
   * Thief's passage, then its gaps). Answered with the item as it now is; asking again answers the same.
   */
  async begin(id: string, userId: string, index: number): Promise<{ item: unknown }> {
    return this.tx(async (client) => {
      const row = await this.load(client, id, userId, true);
      const engine = this.engine(row.game);
      if (!engine.begin) throw new AppError('NO_STUDY', 409, 'this game’s items are not studied first');
      if (row.finished_at) throw new AppError('GAME_SESSION_FINISHED', 409, 'this round is finished');
      if (row.expired) throw new AppError('GAME_SESSION_EXPIRED', 410, 'this round has expired; start a new one');
      const item = row.items[index];
      if (!item) throw new AppError('ITEM_NOT_IN_SESSION', 404, 'no such item in this round');
      const meta = engine.begin({ items: row.items, meta: row.meta }, index);
      if (meta) await client.query(`UPDATE game_sessions SET meta = $2::jsonb WHERE id = $1`, [row.id, JSON.stringify(meta)]);
      return { item: engine.view(item, index, meta ?? row.meta) };
    });
  }

  /**
   * Spend a hint on an open round under the round's lock, so two at once are two hints. Answered with the board as it
   * now stands.
   */
  async hint(id: string, userId: string, raw: unknown): Promise<{ board: unknown }> {
    return this.tx(async (client) => {
      const row = await this.load(client, id, userId, true);
      const engine = this.engine(row.game);
      if (!engine.spendHint || !engine.hintAsk) throw new AppError('NO_HINTS', 409, 'this game has no hints to spend');
      if (row.finished_at) throw new AppError('GAME_SESSION_FINISHED', 409, 'this round is finished');
      if (row.expired) throw new AppError('GAME_SESSION_EXPIRED', 410, 'this round has expired; start a new one');
      const ask = engine.hintAsk.safeParse(raw ?? {});
      if (!ask.success) throw new AppError('BAD_REQUEST', 400, 'that is not a hint this game gives');
      const states = statesOf(row.total_count, await this.answersOf(client, row.id));
      const meta = engine.spendHint({ items: row.items, meta: row.meta, states }, ask.data);
      await client.query(`UPDATE game_sessions SET meta = $2::jsonb WHERE id = $1`, [row.id, JSON.stringify(meta)]);
      return { board: engine.board ? engine.board(row.items, meta, states) : null };
    });
  }

  /**
   * Close and pay the round, once. Finishing again returns the results it was paid with. Untried items count as missed:
   * a round is scored out of all of it. `tries` are those the app judged itself and has not sent yet.
   */
  async finish(id: string, userId: string, tries: readonly SoloTry[] = []): Promise<SoloResults> {
    const now = new Date();
    const out = await this.tx(async (client) => {
      const row = await this.load(client, id, userId, true);
      if (row.finished_at) return { results: row.results!, fresh: false };
      if (row.expired) throw new AppError('GAME_SESSION_EXPIRED', 410, 'this round has expired; start a new one');
      const engine = this.engine(row.game);
      const states = statesOf(row.total_count, await this.recordTries(client, row, tries));
      const items: ItemOutcome[] = row.items.map((item, i) => ({
        index: i,
        key: item.key,
        level: item.level,
        answered: states[i]!.attempts > 0,
        correct: states[i]!.correct,
        firstTry: states[i]!.firstTry,
      }));
      // only the lessons' exercises pay; a game played alone is scored and counted, and earns no XP
      const source = this.rules(engine).source;
      const paid = await payRound(client, this.deps, { sessionId: row.id, userId, game: row.game, source, items, now });
      const won = engine.won ? engine.won(states) : paid.firstTry === paid.total;
      const results: SoloResults = { ...paid, ...dayIn(row.meta), record: await this.record(client, row, paid.firstTry, won) };
      await engine.finished?.(client, { userId, dialect: row.dialect, meta: row.meta, items: row.items, results });
      await client.query(
        `UPDATE game_sessions SET finished_at = $2, results = $3::jsonb, xp_awarded = $4, learning_counted = $5, correct_count = $6, first_try_count = $7
          WHERE id = $1`,
        [row.id, now, JSON.stringify(results), results.xp, results.learningCounted, results.correct, results.firstTry],
      );
      return { results, fresh: true };
    });
    // best-effort, after the commit, idempotent
    if (out.fresh && out.results.streak !== null && this.deps.milestones) {
      await this.deps.milestones.recordStreak(userId, out.results.streak).catch((err) => this.deps.log?.warn({ err }, 'streak milestone not recorded'));
    }
    return out.results;
  }

  /**
   * Housekeeping: delete rounds long finished or expired and old `game_seen` rows. Idempotent, so several instances may
   * run it at once.
   */
  async housekeeping(): Promise<{ sessions: number; seen: number }> {
    const sessions = await deleteInBatches(
      this.pool,
      'game_sessions',
      `(finished_at IS NOT NULL AND finished_at < now() - interval '90 days') OR (finished_at IS NULL AND expires_at < now() - interval '7 days')`,
    );
    const seen = await deleteInBatches(this.pool, 'game_seen', `last_seen_at < now() - interval '365 days'`);
    return { sessions, seen };
  }
}
