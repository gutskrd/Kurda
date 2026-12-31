/**
 * The learning games' routes: playing them, and writing their content.
 *
 * For learners (any signed-in learner, guests included, as for lessons and practice):
 *   GET  /games/availability?dialect=kmr|ckb          which games have enough approved content, per level (no account needed);
 *                                                     without a dialect, both varieties as `{ dialects }`
 *   GET  /games/build-sentence/ladder?dialect=         the ladder, how far this learner has climbed, a round to come back to
 *   GET  /games/solo/open?game=&dialect=               where the learner stands: a round left unfinished, today's shared rounds, their record
 *   POST /games/solo/sessions                          { game, dialect, difficulty, checks? }: a new round, in place of the one left open (20 a minute); `checks` for an app that judges it itself
 *   GET  /games/solo/sessions/:id?checks=1             a round as it stands
 *   POST /games/solo/sessions/:id/answers              { index, answer, attempt? }: one try, checked here
 *   PUT  /games/solo/sessions/:id/tries                { tries }: those the app judged itself, sent when the round is left before its end
 *   POST /games/solo/sessions/:id/finish               { tries? }: pay it once and say how it went, with the tries not sent yet
 *   POST /games/solo/sessions/:id/hints                { evidence? }: spend a hint (Detective), answered with the board
 *   POST /games/solo/sessions/:id/begin                { index }: an item's study gives way to its gaps (The Memory Thief), answered with the item
 *   GET  /games/solo/sessions/:id/clips/:clip          a round's recording by its opaque handle (no token: the address is the permission)
 *   GET  /games/who-am-i/couch?dialect=                 Who Am I? on one phone: the difficulties it is offered at (both without one)
 *   POST /games/who-am-i/couch/deal                     { dialect, difficulty, players }: a card for everyone in the room (10 a minute)
 *   GET  /games/impostor/couch?dialect=                Impostor on one phone: the difficulties and categories it is offered in (both without one)
 *   POST /games/impostor/couch/deck                    { dialect, difficulty, category?, count? }: an evening's cards (10 a minute)
 *   POST /games/colouring/finished                     a picture of the colouring game was painted to the end (30 a minute)
 *
 * The solo games (Build a Sentence, The Memory Thief, Hear It, Find It, Detective) are engines registered with the solo
 * round, each counting its own availability where rows alone do not say it. What Would You Say? is retired: it has no
 * engine, so its rounds can neither be made nor opened.
 *
 * For lesson and story editors (content.edit) and publishers (content.publish), behind the admin 2FA gate:
 *   GET    /admin/game-content?game&kind&dialect&level&status&review&source&q&limit&offset
 *   GET    /admin/game-content/readiness                each game's approved content per variety, and every row's state
 *   GET    /admin/game-content/:id
 *   POST   /admin/game-content                          { kind, dialect, level, payload }: a new draft
 *   PUT    /admin/game-content/:id                      { level, payload, lockVersion }
 *   POST   /admin/game-content/:id/submit               { lockVersion }
 *   POST   /admin/game-content/:id/(publish|unpublish|archive)  { lockVersion }   (content.publish)
 *   POST   /admin/game-content/:id/review               { approved, note?, lockVersion }   (content.publish)
 *   POST   /admin/game-content/:id/clear-reports        { lockVersion }: the card is right, players' reports go   (content.publish)
 *   DELETE /admin/game-content/:id?lockVersion=
 *   POST   /admin/game-content/import                   { from: 'lessons' | 'stories' | 'vocabulary', dialect, limit? }: drafts from approved content
 *   GET    /admin/game-content/vocabulary?dialect&q&limit   published vocabulary, for a card editor to pick its Kurdish from
 *   GET    /admin/game-content/lines?dialect=&q=         published lines to copy into a case
 *   GET    /admin/game-content/words?dialect&q&from      approved words to make a card of (word-cards.ts)
 *   POST   /admin/game-content/from-word                { kind, dialect, ref, level, … }: an identity as a draft, its Kurdish copied
 *   PUT    /admin/game-content/:id/translations/:locale         { payload }: a riddle's or a proverb's text in one language (content-translations.ts)
 *   POST   /admin/game-content/:id/translations/:locale/review  { status, note? }: that language read, or to be read again   (content.publish)
 *
 * Riddles and proverbs are game content too, for the workflow above, and their learner routes are registered here
 * (lore/routes.ts): the proverbs' round is a solo round, made and paid by the same kit.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import {
  APP_LOCALE_CODES,
  GAME_CONTENT_KINDS,
  GAME_CONTENT_REVIEW,
  GAME_CONTENT_REVIEW_NOTE_MAX,
  GAME_CONTENT_SOURCES,
  GAME_CONTENT_STATUSES,
  GAME_DIALECTS,
  GAME_DIFFICULTIES,
  LEARN_GAME_IDS,
  PROVERB_ROUND_MODES,
  SOLO_ROUND_ITEMS,
  TRANSLATION_REVIEW,
  isDailyPlayGame,
  lastLetterAvailability,
} from '@kurda/shared';
import { requireAuth } from '../plugins/auth.js';
import { dailyPlayFor } from '../plus/daily-play.js';
import { pageQuery } from '../http/query.js';
import { XpService } from '../xp/service.js';
import { StreakService } from '../streaks/service.js';
import { DailyGoalService } from '../goals/service.js';
import type { MilestoneRecorder } from '../achievements/service.js';
import type { AppConfig } from '../config/env.js';
import { RecordingFiles, type RecordingFileOptions } from '../speakers/recording-file.js';
import { TrustedSources } from './sources.js';
import { BuildSentenceGame } from './build-sentence.js';
import { MemoryThiefGame } from './memory-thief.js';
import { HearItGame } from './hear-it.js';
import { DetectiveGame } from './detective.js';
import { FlightGame } from './flight.js';
import { registerGameClipRoute } from './clips.js';
import { GameAvailabilityService, type GameCounters } from './availability.js';
import { lastLetterCounts } from '../mp/games/last-letter.js';
import { answerBody, checksAsk, finishBody, triesBody, viewQuery } from './solo-asks.js';
import { SoloService } from './solo.js';
import { GameContentAdminService } from './content-admin.js';
import { GameContentTranslations } from './content-translations.js';
import { ProverbRound } from '../lore/proverb-round.js';
import { registerLoreRoutes } from '../lore/routes.js';
import { registerWhoAmICouchRoutes } from './who-am-i.js';
import { registerGameWordRoutes } from './word-cards.js';
import { registerColouringRoutes } from './colouring.js';
import { registerCouchRoutes } from './couch.js';
import { requirePermission } from '../admin/permissions.js';

const absentIfEmpty = (v: unknown): unknown => (v === '' ? undefined : v);
const dialectQuery = z.object({ dialect: z.enum(GAME_DIALECTS) });
// without a dialect, both varieties' answers (shared `readEveryDialect`)
const anyDialectQuery = z.object({ dialect: z.enum(GAME_DIALECTS).optional() });
const openQuery = z.object({ game: z.enum(LEARN_GAME_IDS), dialect: z.enum(GAME_DIALECTS) });
const idParam = z.object({ id: lowerUuid() });
const createBody = z.object({
  game: z.enum(LEARN_GAME_IDS),
  dialect: z.enum(GAME_DIALECTS),
  difficulty: z.enum(GAME_DIFFICULTIES),
  locale: z.enum(APP_LOCALE_CODES).optional(),
  ...checksAsk,
});

const listQuery = z.object({
  game: z.preprocess(absentIfEmpty, z.enum(LEARN_GAME_IDS).optional()),
  kind: z.preprocess(absentIfEmpty, z.enum(GAME_CONTENT_KINDS).optional()),
  dialect: z.preprocess(absentIfEmpty, z.enum(GAME_DIALECTS).optional()),
  level: z.preprocess(absentIfEmpty, z.coerce.number().int().min(1).max(5).optional()),
  status: z.preprocess(absentIfEmpty, z.enum(GAME_CONTENT_STATUSES).optional()),
  review: z.preprocess(absentIfEmpty, z.enum([...GAME_CONTENT_REVIEW, 'reported']).optional()),
  source: z.preprocess(absentIfEmpty, z.enum(GAME_CONTENT_SOURCES).optional()),
  q: z.preprocess(absentIfEmpty, z.string().max(80).optional()),
  ...pageQuery,
});
const lockBody = z.object({ lockVersion: z.number().int().min(0) });
const createContentBody = z.object({
  kind: z.enum(GAME_CONTENT_KINDS),
  dialect: z.enum(GAME_DIALECTS),
  level: z.number().int().min(1).max(5),
  payload: z.unknown(),
});
const updateContentBody = lockBody.extend({ level: z.number().int().min(1).max(5), payload: z.unknown() });
const reviewBody = lockBody.extend({ approved: z.boolean(), note: z.string().max(GAME_CONTENT_REVIEW_NOTE_MAX).nullish() });
const deleteQuery = z.object({ lockVersion: z.coerce.number().int().min(0) });
const importBody = z.object({
  from: z.enum(['lessons', 'stories', 'vocabulary']),
  dialect: z.enum(GAME_DIALECTS),
  limit: z.number().int().min(1).max(2000).optional(),
});
const vocabularyQuery = z.object({
  dialect: z.enum(GAME_DIALECTS),
  q: z.preprocess(absentIfEmpty, z.string().max(60).optional()),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
const hintBody = z.object({ evidence: z.string().max(40).optional() });
const beginBody = z.object({ index: z.number().int().min(0).max(SOLO_ROUND_ITEMS * 4) });
/**
 * Rounds a learner may start per minute, a fifth of other routes' limit: making one reads the game's pools and lays out
 * every item, and nobody plays a round in three seconds.
 */
const ROUNDS_PER_MINUTE = 20;
/** After a start the server first answers whoever waited for it. */
const READY_AFTER_MS = 20_000;
const linesQuery = z.object({ dialect: z.enum(GAME_DIALECTS), q: z.preprocess(absentIfEmpty, z.string().max(80).optional()) });
const translationParams = z.object({ id: lowerUuid(), locale: z.enum(APP_LOCALE_CODES) });
const translationBody = z.object({ payload: z.unknown() });
const translationReviewBody = z.object({ status: z.enum(TRANSLATION_REVIEW), note: z.string().max(GAME_CONTENT_REVIEW_NOTE_MAX).nullish() });

function context(req: FastifyRequest): { adminId: string; requestId: string } {
  return { adminId: req.user!.id, requestId: req.id };
}

export interface LearnGameDeps {
  xp: XpService;
  milestones?: MilestoneRecorder;
  /** where a dictionary pronunciation may be fetched from, for a round's clips */
  config?: Pick<AppConfig, 'CDN_BASE_URL'> & Partial<Pick<AppConfig, 'NODE_ENV'>>;
  /** test seams for reading a recording from another site */
  recordingFiles?: RecordingFileOptions;
}

/** Everything the learning games need, made once, for the routes and for the tests. */
export function learnGameServices(app: FastifyInstance, deps: LearnGameDeps) {
  const cache = app.hasDecorator('cache') ? app.cache : null;
  const sources = new TrustedSources(app.db, cache);
  const sentences = new BuildSentenceGame(sources);
  const memory = new MemoryThiefGame(sources);
  const hearing = new HearItGame(sources);
  const counters: GameCounters = {
    'memory-thief': { count: async (dialect) => ({ levels: await memory.levels(dialect) }) },
    'hear-it': { count: (dialect) => hearing.availability(dialect) },
    // a word chain is offered by its own rule (a dictionary big enough to check words fairly), the same one its page asks
    'last-letter': {
      count: async (dialect) => {
        const { words, hevalo } = await lastLetterCounts(app.db, dialect);
        // the count shown against the minimum is the words a chain can check, which is what the minimum is of
        const n = words;
        return { levels: { 1: n, 2: n, 3: n, 4: n, 5: n }, difficulties: lastLetterAvailability(dialect, words, hevalo).group ? [...GAME_DIFFICULTIES] : [] };
      },
    },
  };
  const availability = new GameAvailabilityService(app.db, sources, sentences, counters, cache);
  const solo = new SoloService(app.db, {
    xp: deps.xp,
    streaks: new StreakService(app.db),
    goals: new DailyGoalService(app.db),
    milestones: deps.milestones,
    log: app.log,
    redis: app.hasDecorator('redis') ? app.redis : undefined,
  });
  solo.register(sentences);
  solo.register(memory);
  solo.register(hearing);
  solo.register(new DetectiveGame(sources));
  solo.register(new FlightGame(sources));
  // the Stories' proverbs, a round of each way to play them
  for (const mode of PROVERB_ROUND_MODES) solo.register(new ProverbRound(mode));
  const translations = new GameContentTranslations(app.db);
  const content = new GameContentAdminService(app.db, sources, availability, cache, translations);
  return { sources, sentences, memory, hearing, availability, solo, content, translations };
}

export function registerLearnGameRoutes(server: FastifyInstance, deps: LearnGameDeps): ReturnType<typeof learnGameServices> {
  const app = zodRoutes(server);
  const services = learnGameServices(server, deps);
  const { sentences, availability, solo, content, translations } = services;
  // the Stories' riddles and proverbs, read and played by learners
  registerLoreRoutes(server, { xp: deps.xp, solo });
  // the admin's cards made from approved words
  registerGameWordRoutes(server, services.sources, content);
  // Who Am I? on one phone passed round a room: where it is offered, and a card for everyone
  registerWhoAmICouchRoutes(server, services.sources);
  // Impostor on one phone passed round a room: where it is offered, and an evening's cards
  registerCouchRoutes(server, services.sources);
  // the colouring game, played on the phone alone: its day's round
  registerColouringRoutes(server);

  // What the rounds are made of takes seconds to read: worked out soon after a start, before somebody's first round waits.
  if (deps.config?.NODE_ENV === 'production') {
    const ready = async (): Promise<void> => {
      for (const dialect of GAME_DIALECTS) for (const game of [services.sentences, services.memory, services.hearing]) await game.pool(dialect);
    };
    const soon = setTimeout(() => void ready().catch((err) => app.log.warn({ err }, 'the learning games could not be made ready')), READY_AFTER_MS);
    soon.unref?.();
    app.addHook('onClose', async () => clearTimeout(soon));
  }

  // housekeeping: every 6 hours, and once 5 minutes after boot, like the other sweeps
  const sweep = () =>
    void solo
      .housekeeping()
      .then((stats) => app.log.info({ ...stats }, 'learning games sweep'))
      .catch((err) => app.log.warn({ err }, 'learning games sweep failed'));
  const firstSweep = setTimeout(sweep, 5 * 60 * 1000);
  const sweeps = setInterval(sweep, 6 * 60 * 60 * 1000);
  firstSweep.unref?.();
  sweeps.unref?.();
  app.addHook('onClose', async () => {
    clearTimeout(firstSweep);
    clearInterval(sweeps);
  });

  app.get('/games/availability', { schema: { querystring: anyDialectQuery } }, async (req) => {
    const { dialect } = req.query;
    return dialect ? availability.forDialect(dialect) : { dialects: await Promise.all(GAME_DIALECTS.map((d) => availability.forDialect(d))) };
  });

  app.get('/games/build-sentence/ladder', { schema: { querystring: dialectQuery }, preHandler: requireAuth }, async (req) => {
    const { dialect } = req.query;
    const [ladder, open] = await Promise.all([sentences.ladder(app.db, req.user!.id, dialect), solo.open(req.user!.id, 'build-sentence', dialect)]);
    return { ...ladder, open };
  });

  // a round's recordings, by the opaque handle each item carries (games/clips.ts): no token, the address is the permission
  registerGameClipRoute(server, new RecordingFiles(app.db, app.storage, deps.config ?? {}, deps.recordingFiles));

  app.get('/games/solo/open', { schema: { querystring: openQuery }, preHandler: requireAuth }, async (req) => {
    const q = req.query;
    return solo.standing(req.user!.id, q.game, q.dialect);
  });

  app.post(
    '/games/solo/sessions',
    { schema: { body: createBody }, config: { rateLimit: { max: ROUNDS_PER_MINUTE, windowMs: 60_000 } }, preHandler: requireAuth },
    async (req, reply) => {
      const b = req.body;
      const userId = req.user!.id;
      const start = () => solo.create(userId, b.game, b.dialect, b.difficulty, { locale: b.locale, checks: b.checks });
      // the Games page's games use the day's round; a lesson's practice (Build a Sentence, Hear It) never does
      return reply.code(201).send(await (isDailyPlayGame(b.game) ? dailyPlayFor(server).around(userId, b.game, start) : start()));
    },
  );

  app.get('/games/solo/sessions/:id', { schema: { params: idParam, querystring: viewQuery }, preHandler: requireAuth }, async (req) =>
    solo.view(req.params.id, req.user!.id, { checks: req.query.checks === '1' }),
  );

  app.post('/games/solo/sessions/:id/answers', { schema: { params: idParam, body: answerBody }, preHandler: requireAuth }, async (req) => {
    const b = req.body;
    return solo.answer(req.params.id, req.user!.id, b.index, b.answer, b.attempt);
  });

  app.post('/games/solo/sessions/:id/hints', { schema: { params: idParam, body: hintBody }, preHandler: requireAuth }, async (req) =>
    solo.hint(req.params.id, req.user!.id, req.body),
  );

  app.post('/games/solo/sessions/:id/begin', { schema: { params: idParam, body: beginBody }, preHandler: requireAuth }, async (req) =>
    solo.begin(req.params.id, req.user!.id, req.body.index),
  );

  app.put('/games/solo/sessions/:id/tries', { schema: { params: idParam, body: triesBody }, preHandler: requireAuth }, async (req) =>
    solo.keep(req.params.id, req.user!.id, req.body.tries),
  );

  app.post(
    '/games/solo/sessions/:id/finish',
    { schema: { params: idParam, body: finishBody }, preHandler: requireAuth },
    async (req) => solo.finish(req.params.id, req.user!.id, req.body?.tries),
  );

  const canEdit = [requireAuth, requirePermission('content.edit')];
  const canPublish = [requireAuth, requirePermission('content.publish')];

  app.get('/admin/game-content', { schema: { querystring: listQuery }, preHandler: canEdit }, async (req) => {
    const q = req.query;
    return content.list(q);
  });

  app.get('/admin/game-content/readiness', { preHandler: canEdit }, async () => content.readiness());

  app.get('/admin/game-content/vocabulary', { schema: { querystring: vocabularyQuery }, preHandler: canEdit }, async (req) => {
    const q = req.query;
    return content.vocabulary(q.dialect, q.q, q.limit);
  });

  app.get('/admin/game-content/lines', { schema: { querystring: linesQuery }, preHandler: canEdit }, async (req) => {
    const q = req.query;
    return { lines: await content.publishedLines(q.dialect, q.q ?? '') };
  });

  app.get('/admin/game-content/:id', { schema: { params: idParam }, preHandler: canEdit }, async (req, reply) => {
    const row = await content.get(req.params.id);
    if (!row) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such content' });
    return row;
  });

  app.post('/admin/game-content', { schema: { body: createContentBody }, preHandler: canEdit }, async (req, reply) => {
    const b = req.body;
    return reply.code(201).send(await content.create({ kind: b.kind, dialect: b.dialect, level: b.level, payload: b.payload }, context(req)));
  });

  app.put('/admin/game-content/:id', { schema: { params: idParam, body: updateContentBody }, preHandler: canEdit }, async (req) => {
    const b = req.body;
    return content.update(req.params.id, { level: b.level, payload: b.payload, lockVersion: b.lockVersion }, context(req));
  });

  app.post('/admin/game-content/:id/submit', { schema: { params: idParam, body: lockBody }, preHandler: canEdit }, async (req) => {
    const { lockVersion } = req.body;
    return content.transition(req.params.id, 'submit', { ...context(req), lockVersion });
  });

  for (const action of ['publish', 'unpublish', 'archive'] as const) {
    app.post(`/admin/game-content/:id/${action}`, { schema: { params: idParam, body: lockBody }, preHandler: canPublish }, async (req) => {
      const { lockVersion } = req.body;
      return content.transition(req.params.id, action, { ...context(req), lockVersion });
    });
  }

  app.post('/admin/game-content/:id/review', { schema: { params: idParam, body: reviewBody }, preHandler: canPublish }, async (req) => {
    const b = req.body;
    return content.review(req.params.id, { approved: b.approved, note: b.note ?? null }, { ...context(req), lockVersion: b.lockVersion });
  });

  app.post('/admin/game-content/:id/clear-reports', { schema: { params: idParam, body: lockBody }, preHandler: canPublish }, async (req) =>
    content.clearReports(req.params.id, { ...context(req), lockVersion: req.body.lockVersion }),
  );

  app.put('/admin/game-content/:id/translations/:locale', { schema: { params: translationParams, body: translationBody }, preHandler: canEdit }, async (req, reply) => {
    const { id, locale } = req.params;
    await translations.save(id, locale, req.body.payload, context(req));
    const row = await content.get(id);
    if (!row) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such content' });
    return row;
  });

  app.post(
    '/admin/game-content/:id/translations/:locale/review',
    { schema: { params: translationParams, body: translationReviewBody }, preHandler: canPublish },
    async (req, reply) => {
      const { id, locale } = req.params;
      const b = req.body;
      await translations.review(id, locale, { status: b.status, note: b.note ?? null }, context(req));
      const row = await content.get(id);
      if (!row) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such content' });
      return row;
    },
  );

  app.delete('/admin/game-content/:id', { schema: { params: idParam, querystring: deleteQuery }, preHandler: canEdit }, async (req) => {
    const { id } = req.params;
    const { lockVersion } = req.query;
    await content.delete(id, { ...context(req), lockVersion });
    return { id, deleted: true };
  });

  app.post('/admin/game-content/import', { schema: { body: importBody }, preHandler: canEdit }, async (req) => {
    const b = req.body;
    if (b.from === 'vocabulary') return content.importStarterWordCards(b.dialect, context(req), b.limit);
    return b.from === 'lessons'
      ? content.importLessonSentences(b.dialect, context(req), b.limit)
      : content.importStoryPassages(b.dialect, context(req), b.limit);
  });

  return services;
}
