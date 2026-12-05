import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAccount } from '../plugins/auth.js';
import { requireBirthMonth } from '../users/age.js';
import { requireParental } from '../parental/supervision.js';
import { RhymeMatchService, type RhymeMatchDeps } from './rhyme-match-service.js';
import { dailyPlayFor } from '../plus/daily-play.js';

const createBody = z.object({
  dialect: z.enum(['kurmanci', 'sorani']).default('kurmanci'),
  maxPlayers: z.number().int().min(2).max(8).optional(),
  windowMs: z.number().int().min(30_000).max(180_000).optional(),
  // who may join: the host's friends (default), or any adult with the link
  access: z.enum(['friends', 'open']).optional(),
});
const submitBody = z.object({ word: z.string().min(1).max(64) });
const removeBody = z.object({ seat: z.number().int().min(1).max(64) });
const idParam = z.object({ id: lowerUuid() });

const notFound = (reply: FastifyReply) => reply.code(404).send({ code: 'NOT_FOUND', message: 'no such match' });

/**
 * Rhyme multiplayer routes (1v1 and free-for-all), server-authoritative and authenticated; submit is rate-limited and
 * state and results are poll-safe. Solo training stays on /rhyme. As for Peyvok Battle, creating and joining need a
 * birth month, and only members get a match's state or results.
 */
export function registerRhymeMatchRoutes(app: FastifyInstance, deps: Omit<RhymeMatchDeps, 'publicUrl'> = {}): void {
  const matches = new RhymeMatchService(app.db, {
    ...deps,
    publicUrl: (k) => (app.storage ? app.storage.publicUrl(k) : null),
  });

  /** Create a match lobby (creator auto-joins). */
  app.post('/rhyme/matches', { schema: { body: createBody }, config: { rateLimit: { max: 20, windowMs: 60_000 } }, preHandler: [requireAccount, requireBirthMonth, requireParental('games')] }, async (req, reply) => {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof createBody>;
    const res = await dailyPlayFor(app).around(userId, 'rhyme', () => matches.create(userId, body), (r) => r.ok);
    if (!res.ok) {
      if (res.reason === 'open-needs-adult') {
        return reply.code(403).send({ code: 'OPEN_GAMES_ADULTS_ONLY', message: 'only adults can open a game to everyone' });
      }
      return reply.code(503).send({ code: 'EMPTY_LEXICON', message: 'no words available for play' });
    }
    return reply.code(201).send(res.match);
  });

  /** Join an open lobby. */
  app.post('/rhyme/matches/:id/join', { schema: { params: idParam }, config: { skipValidation: true }, preHandler: [requireAccount, requireBirthMonth, requireParental('games')] }, async (req, reply) => {
    const res = await matches.join((req.params as { id: string }).id, req.user!.id);
    if (res.ok) return res.match;
    switch (res.reason) {
      case 'not-found':
        return notFound(reply);
      case 'not-open':
        return reply.code(409).send({ code: 'NOT_OPEN', message: 'this match already started' });
      case 'full':
        return reply.code(409).send({ code: 'MATCH_FULL', message: 'this match is full' });
      case 'already-joined':
        return reply.code(409).send({ code: 'ALREADY_JOINED', message: 'you are already in this match' });
    }
  });

  /** Creator starts the match (needs ≥2 players). */
  app.post('/rhyme/matches/:id/start', { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAccount }, async (req, reply) => {
    const res = await matches.start((req.params as { id: string }).id, req.user!.id);
    if (res.ok) return res.match;
    switch (res.reason) {
      case 'not-found':
        return notFound(reply);
      case 'forbidden':
        return reply.code(403).send({ code: 'FORBIDDEN', message: 'only the host can start the match' });
      case 'not-lobby':
        return reply.code(409).send({ code: 'NOT_LOBBY', message: 'this match already started' });
      case 'need-two':
        return reply.code(409).send({ code: 'NEED_TWO', message: 'at least two players are needed' });
    }
  });

  /** Leave: a lobby (the host leaving calls it off), or a match under way (your score stands). */
  app.post('/rhyme/matches/:id/leave', { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAccount }, async (req, reply) => {
    const res = await matches.leave((req.params as { id: string }).id, req.user!.id);
    if (!res.ok) return notFound(reply);
    return { ok: true };
  });

  /** The host takes a player out of the lobby, by seat. */
  app.post('/rhyme/matches/:id/remove', { schema: { params: idParam, body: removeBody }, preHandler: requireAccount }, async (req, reply) => {
    const { seat } = req.body as z.infer<typeof removeBody>;
    const res = await matches.remove((req.params as { id: string }).id, req.user!.id, seat);
    if (res.ok) return res.match;
    switch (res.reason) {
      case 'not-found':
        return notFound(reply);
      case 'forbidden':
        return reply.code(403).send({ code: 'FORBIDDEN', message: 'only the host can remove a player' });
      case 'not-lobby':
        return reply.code(409).send({ code: 'NOT_LOBBY', message: 'players can only be removed before the start' });
      case 'no-seat':
        return reply.code(404).send({ code: 'NO_SUCH_SEAT', message: 'nobody is in that seat' });
    }
  });

  /** Submit a rhyme (scored server-side); returns the result + live scoreboard. */
  app.post(
    '/rhyme/matches/:id/submissions',
    { schema: { params: idParam, body: submitBody }, config: { rateLimit: { max: 120, windowMs: 60_000 } }, preHandler: requireAccount },
    async (req, reply) => {
      const { word } = req.body as z.infer<typeof submitBody>;
      const res = await matches.submit((req.params as { id: string }).id, req.user!.id, word);
      if (res.ok) return { match: res.match, result: res.result };
      switch (res.reason) {
        case 'not-found':
          return notFound(reply);
        case 'not-in-match':
          return reply.code(403).send({ code: 'NOT_IN_MATCH', message: 'you are not in this match' });
        case 'not-active':
          return reply.code(409).send({ code: 'NOT_ACTIVE', message: 'this match is not in play' });
      }
    },
  );

  /**
   * The caller's live match view (own words, shared scoreboard, time left). Someone who may join sees the lobby; a
   * latecomer gets 409 GAME_STARTED rather than "time's up".
   */
  app.get('/rhyme/matches/:id', { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAccount }, async (req, reply) => {
    const res = await matches.read((req.params as { id: string }).id, req.user!.id);
    if (res.ok) return res.match;
    if (res.reason === 'started') {
      return reply.code(409).send({ code: 'GAME_STARTED', message: 'this match has already started' });
    }
    return notFound(reply);
  });

  /** Post-match results: placement + scores + everyone's used words + XP. */
  app.get('/rhyme/matches/:id/results', { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAccount }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const results = await matches.results(id, req.user!.id);
    if (results) return results;
    // members are told it is not over yet; anyone else, that it does not exist
    if (!(await matches.isMember(id, req.user!.id))) return notFound(reply);
    return reply.code(409).send({ code: 'NOT_FINISHED', message: 'results are available once the match ends' });
  });
}
