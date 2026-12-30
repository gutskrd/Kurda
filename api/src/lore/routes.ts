/**
 * The Stories' riddles and proverbs for learners. Riddles are open to everyone; the auth hook sets `req.user` when a
 * bearer is sent, and only then is anything kept or paid.
 *
 *   GET  /riddles?dialect=kmr|ckb          { riddles, daily, solved, total }, with no hints, answers or explanations
 *   GET  /riddles/daily?dialect=           { slug } of the viewer's daily riddle
 *   GET  /riddles/:slug                    { riddle }: its card and the hints this learner has taken
 *   POST /riddles/:slug/hint               { index }: one hint (kept in order for a signed-in learner)
 *   POST /riddles/:slug/guess              { guess, locale? }: { correct: false, near? } or { correct: true, answer, xp }
 *   POST /riddles/:slug/reveal             { answer } (a signed-in learner's riddle is revealed from now on)
 *   GET  /proverbs?dialect=&theme=         { proverbs, themes, today }
 *   GET  /proverbs/:slug                   { proverb }
 *
 * The proverb round is a solo round, so it needs an account (a guest's counts):
 *   POST /proverbs/rounds                  { dialect, mode: 'meaning' | 'situation' | 'complete', checks? }: five items (20 a minute), with what judging them needs for an app that does it itself
 *   GET  /proverbs/rounds/open?dialect=&mode=   { id } of the unfinished round of that mode, or null
 *   GET  /proverbs/rounds/:id?checks=1     the round as it stands
 *   POST /proverbs/rounds/:id/answers      { index, answer: { choice }, attempt? }: one try
 *   PUT  /proverbs/rounds/:id/tries        { tries }: those the app judged itself, sent when the round is left before its end
 *   POST /proverbs/rounds/:id/finish       { tries? }: close and count it (no XP)
 * Its id is a solo round's, so the games' session routes answer for it too.
 *
 * Hints, guesses and reveals are capped at thirty a minute per learner (or address when signed out), so a looping
 * client cannot try the dictionary against a riddle.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import {
  GAME_DIALECTS,
  GAME_SLUG_PATTERN,
  LORE_COUNTS,
  LORE_LIMITS,
  PROVERB_ROUND_GAMES,
  PROVERB_ROUND_MODES,
  PROVERB_THEMES,
  isAppLocale,
} from '@kurda/shared';
import { requireAuth } from '../plugins/auth.js';
import { answerBody, checksAsk, finishBody, triesBody, viewQuery } from '../games/solo-asks.js';
import type { SoloService } from '../games/solo.js';
import type { XpService } from '../xp/service.js';
import { RiddleService } from './riddles.js';
import { ProverbService } from './proverbs.js';

const absentIfEmpty = (v: unknown): unknown => (v === '' ? undefined : v);
const dialectQuery = z.object({ dialect: z.enum(GAME_DIALECTS) });
const proverbQuery = z.object({ dialect: z.enum(GAME_DIALECTS), theme: z.preprocess(absentIfEmpty, z.enum(PROVERB_THEMES).optional()) });
const slugParam = z.object({ slug: z.string().regex(GAME_SLUG_PATTERN) });
const hintBody = z.object({ index: z.number().int().min(0).max(LORE_COUNTS.hints.max - 1) });
// the interface language, so a guess that is the answer in it can be told to say it in Kurdish
const guessBody = z.object({ guess: z.string().trim().min(1).max(LORE_LIMITS.answer * 2), locale: z.string().max(8).optional() });
const idParam = z.object({ id: lowerUuid() });
const openQuery = z.object({ dialect: z.enum(GAME_DIALECTS), mode: z.enum(PROVERB_ROUND_MODES) });
const roundBody = openQuery.extend(checksAsk);

const TRIES = { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } };
const ROUNDS = { rateLimit: { max: 20, windowMs: 60_000, per: 'user-or-ip' as const } };

/** Proverbs have no difficulty, but the solo round table requires one, so rounds are filed under the middle one. */
const PROVERB_ROUND_DIFFICULTY = 'intermediate';

const viewer = (req: FastifyRequest): string | null => req.user?.id ?? null;

export interface LoreDeps {
  xp: XpService;
  solo: SoloService;
}

export function registerLoreRoutes(server: FastifyInstance, deps: LoreDeps): { riddles: RiddleService; proverbs: ProverbService } {
  const app = zodRoutes(server);
  const riddles = new RiddleService(app.db, deps.xp);
  const proverbs = new ProverbService(app.db);

  app.get('/riddles', { schema: { querystring: dialectQuery } }, async (req) => riddles.list(req.query.dialect, viewer(req)));

  app.get('/riddles/daily', { schema: { querystring: dialectQuery } }, async (req) =>
    riddles.daily(req.query.dialect, viewer(req)),
  );

  app.get('/riddles/:slug', { schema: { params: slugParam } }, async (req) => riddles.detail(req.params.slug, viewer(req)));

  app.post('/riddles/:slug/hint', { schema: { params: slugParam, body: hintBody }, config: TRIES }, async (req) =>
    riddles.hint(req.params.slug, req.body.index, viewer(req)),
  );

  app.post('/riddles/:slug/guess', { schema: { params: slugParam, body: guessBody }, config: TRIES }, async (req) =>
    riddles.guess(
      req.params.slug,
      req.body.guess,
      viewer(req),
      isAppLocale(req.body.locale) ? req.body.locale : null,
    ),
  );

  app.post('/riddles/:slug/reveal', { schema: { params: slugParam }, config: { ...TRIES, skipValidation: true } }, async (req) =>
    riddles.reveal(req.params.slug, viewer(req)),
  );

  app.get('/proverbs', { schema: { querystring: proverbQuery } }, async (req) => {
    const q = req.query;
    return proverbs.list(q.dialect, q.theme, viewer(req));
  });

  app.get('/proverbs/:slug', { schema: { params: slugParam } }, async (req) => proverbs.detail(req.params.slug));

  app.post('/proverbs/rounds', { schema: { body: roundBody }, config: ROUNDS, preHandler: requireAuth }, async (req, reply) => {
    const b = req.body;
    return reply.code(201).send(await deps.solo.create(req.user!.id, PROVERB_ROUND_GAMES[b.mode], b.dialect, PROVERB_ROUND_DIFFICULTY, { checks: b.checks }));
  });

  app.get('/proverbs/rounds/open', { schema: { querystring: openQuery }, preHandler: requireAuth }, async (req) => {
    const q = req.query;
    return { id: await deps.solo.open(req.user!.id, PROVERB_ROUND_GAMES[q.mode], q.dialect) };
  });

  app.get('/proverbs/rounds/:id', { schema: { params: idParam, querystring: viewQuery }, preHandler: requireAuth }, async (req) =>
    deps.solo.view(req.params.id, req.user!.id, { checks: req.query.checks === '1' }),
  );

  app.post('/proverbs/rounds/:id/answers', { schema: { params: idParam, body: answerBody }, preHandler: requireAuth }, async (req) => {
    const b = req.body;
    return deps.solo.answer(req.params.id, req.user!.id, b.index, b.answer, b.attempt);
  });

  app.put('/proverbs/rounds/:id/tries', { schema: { params: idParam, body: triesBody }, preHandler: requireAuth }, async (req) =>
    deps.solo.keep(req.params.id, req.user!.id, req.body.tries),
  );

  app.post('/proverbs/rounds/:id/finish', { schema: { params: idParam, body: finishBody }, preHandler: requireAuth }, async (req) =>
    deps.solo.finish(req.params.id, req.user!.id, req.body?.tries),
  );

  return { riddles, proverbs };
}
