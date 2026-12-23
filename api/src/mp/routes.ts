import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { zodRoutes } from '../plugins/zod-provider.js';
import { lowerUuid } from '../http/ids.js';
import { MULTI_GAMES, dailyPlayOf, type LetterDialect, type MultiGame } from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { gameNotFound } from '../play/errors.js';
import { dailyPlayFor } from '../plus/daily-play.js';
import { requireBirthMonth } from '../users/age.js';
import { requireParental } from '../parental/supervision.js';
import type { RoomBus } from '../realtime/bus.js';
import type { XpService } from '../xp/service.js';
import type { LobbyChange } from '../play/types.js';
import type { FriendService } from '../friends/service.js';
import { TableNotifier } from '../table-games/notifier.js';
import { TABLE_RATE_LIMITS, perMinute, pollQuery, scheduleHousekeeping } from '../table-games/http.js';
import type { FreeTextDeps } from './free-text.js';
import { GenericLobbyAdapter } from './adapter.js';
import { MP_ROOM_PREFIX } from './notify.js';
import { MultiplayerService } from './service.js';

declare module 'fastify' {
  interface FastifyInstance {
    /** Present when DATABASE_URL is configured. */
    multiplayer: MultiplayerService;
  }
}

const game = z.enum(MULTI_GAMES);
const lobbyParams = z.object({ game, id: lowerUuid() });
const gameParam = z.object({ game });
// seats are numbered as people join, so a big room with comings and goings runs past its size
const seatBody = z.object({ seat: z.number().int().min(1).max(1000) });
const teamBody = z.object({ seat: z.number().int().min(1).max(100), team: z.number().int().min(1).max(4) });
const dialectQuery = z.object({ dialect: z.enum(['kmr', 'ckb']).optional() });
const familyCodeBody = z.object({ code: z.string().min(1).max(20) });
const familyParams = z.object({ id: lowerUuid() });
/** A game's own choices or move: an object at the door, parsed field by field by the game's module. */
const gameBody = z.record(z.string(), z.unknown());

export interface MultiplayerRouteDeps {
  /** the realtime room bus: wakes a game's long-polls on every instance */
  bus: RoomBus | null;
  xp: XpService;
  /** the chat pipeline, for the games that take free text, and the offense ladder */
  freeText?: Omit<FreeTextDeps, 'db'>;
  /** the play layer's `play_changed` */
  onChange: (game: MultiGame, lobbyId: string, opts?: LobbyChange) => void;
  /** where blocks are made: a block parts the pair in the games they share */
  friends?: Pick<FriendService, 'onBlocked'>;
}

/**
 * The multiplayer games' room routes under `/mp/:game`, one set for every game on the engine. Lobbies are made through
 * the play layer (`POST /play/lobbies`). Every route is members-only: anyone else, and a player the host removed, gets
 * the same 404 as for a missing game (someone the join rule admits may view an open lobby to join it). Joining and
 * playing against Hevalo need a birth month on record.
 *
 * `GET /mp/:game/:id?v=` is the long-poll fallback when realtime is down: it answers at once if the game is past
 * version `v`, else when it moves (or after 20 s, or just after its next deadline). With realtime up, apps read it
 * without `v` on each `play_changed`.
 *
 * Returns the adapters the play layer drives, one per game.
 */
export function registerMultiplayerRoutes(server: FastifyInstance, deps: MultiplayerRouteDeps): GenericLobbyAdapter[] {
  const app = zodRoutes(server);
  const notifier = new TableNotifier(deps.bus, app.log, { roomPrefix: MP_ROOM_PREFIX });
  const rounds = dailyPlayFor(server);
  const mp = new MultiplayerService(app.db, {
    xp: deps.xp,
    notifier,
    freeText: deps.freeText,
    onChange: deps.onChange,
    publicUrl: (k) => (app.storage ? app.storage.publicUrl(k) : null),
    log: app.log,
    cache: app.cache,
  });
  app.decorate('multiplayer', mp);
  // a block parts the pair in the lobbies and the games of free text they share — after it commits
  deps.friends?.onBlocked((blocker, blocked) => mp.onBlock(blocker, blocked));
  // waiting polls are answered before Fastify waits for requests in flight
  app.addHook('preClose', async () => mp.close());

  scheduleHousekeeping(server, 'multiplayer game housekeeping', () => mp.housekeeping());

  /** Whether the game is offered in each dialect now, with friends and against Hevalo (the Learn list asks). */
  app.get('/mp/:game/availability', { schema: { params: gameParam, querystring: dialectQuery }, preHandler: requireAccount }, async (req) => {
    const { game: g } = req.params;
    const { dialect } = req.query;
    const dialects: LetterDialect[] = dialect ? [dialect] : ['kmr', 'ckb'];
    return { dialects: await Promise.all(dialects.map(async (d) => ({ dialect: d, ...(await mp.availability(g, d)) }))) };
  });

  /** One person against Hevalo: started at once. */
  app.post(
    '/mp/:game/solo',
    { schema: { params: gameParam, body: gameBody }, config: perMinute(TABLE_RATE_LIMITS.create), preHandler: [requireAccount, requireBirthMonth] },
    async (req, reply) => {
      const userId = req.user!.id;
      const { game } = req.params;
      return reply.code(201).send(await rounds.around(userId, dailyPlayOf(game), () => mp.createSolo(userId, game, req.body)));
    },
  );

  app.get(
    '/mp/:game/:id',
    { schema: { params: lobbyParams, querystring: pollQuery }, config: perMinute(TABLE_RATE_LIMITS.poll), preHandler: requireAccount },
    async (req) => {
      const { id } = req.params;
      const { v } = req.query;
      // the client giving up (closed tab, aborted request) frees its slot at once
      const view = await mp.poll(id, req.user!.id, v, (stop) => req.raw.once('close', stop));
      return view ?? {};
    },
  );

  app.post(
    '/mp/:game/:id/join',
    {
      schema: { params: lobbyParams },
      config: { ...perMinute(TABLE_RATE_LIMITS.join), skipValidation: true },
      preHandler: [requireAccount, requireBirthMonth, requireParental('games')],
    },
    async (req) => {
      const { id } = req.params;
      const outcome = await mp.join(req.user!.id, id);
      // every refusal of the join rule is the same 404 as a game that does not exist
      if (outcome === 'started') throw new AppError('GAME_STARTED', 409, 'this game has already started');
      if (outcome === 'full') throw new AppError('GAME_FULL', 409, 'this game is full');
      if (outcome === 'not-found') throw gameNotFound();
      return mp.view(id, req.user!.id);
    },
  );

  // a POST with nothing to send: the id in the path is all there is to check
  const bodiless = () => ({
    config: { ...perMinute(TABLE_RATE_LIMITS.play), skipValidation: true },
    schema: { params: lobbyParams },
    preHandler: requireAccount,
  });

  app.post('/mp/:game/:id/start', bodiless(), async (req) => {
    const userId = req.user!.id;
    // the lobby's own game counts, whatever game the path names
    return mp.start(req.params.id, userId, (game, db) => rounds.take(userId, dailyPlayOf(game), { db }));
  });

  app.post('/mp/:game/:id/leave', bodiless(), async (req) => {
    await mp.leave(req.params.id, req.user!.id);
    return { ok: true };
  });

  app.post(
    '/mp/:game/:id/moves',
    { schema: { params: lobbyParams, body: gameBody }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: requireAccount },
    async (req) => mp.move(req.params.id, req.user!.id, req.body),
  );

  app.post(
    '/mp/:game/:id/remove',
    { schema: { params: lobbyParams, body: seatBody }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: requireAccount },
    async (req) => mp.remove(req.params.id, req.user!.id, req.body.seat),
  );

  app.post(
    '/mp/:game/:id/team',
    { schema: { params: lobbyParams, body: teamBody }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: requireAccount },
    async (req) => mp.setTeam(req.params.id, req.user!.id, req.body.seat, req.body.team),
  );

  // A child's profile plays at a table through these routes alone (family/child-gate.ts), never the online games' own:
  // each answers only for a game where nobody writes to anyone, and the join rule admits a child only to their family's
  // or, once a parent says yes, an open one. A child joins by code on `POST /me/code-games/join` (play/routes.ts); the
  // quiz night's older join and paths stay for phones from before it.
  const childOnly = async (req: FastifyRequest): Promise<void> => {
    if (req.user?.child !== true) throw gameNotFound();
  };
  const chatFree = async (id: string): Promise<void> => {
    if (!(await mp.isChatFree(id))) throw gameNotFound();
  };
  const mayStay = async (id: string, childId: string): Promise<void> => {
    if (!(await mp.childMayStay(id, childId))) throw gameNotFound();
  };

  app.post(
    '/me/family/quiz/join',
    { schema: { body: familyCodeBody }, config: perMinute(TABLE_RATE_LIMITS.join), preHandler: [requireAccount, childOnly] },
    async (req) => {
      const id = await mp.joinChatFreeByCode(req.user!.id, req.body.code);
      return mp.view(id, req.user!.id);
    },
  );

  for (const base of ['/me/family/quiz', '/me/code-games/mp']) {
    app.get(
      `${base}/:id`,
      { schema: { params: familyParams, querystring: pollQuery }, config: perMinute(TABLE_RATE_LIMITS.poll), preHandler: [requireAccount, childOnly] },
      async (req) => {
        const { id } = req.params;
        const { v } = req.query;
        await mayStay(id, req.user!.id);
        return (await mp.poll(id, req.user!.id, v, (stop) => req.raw.once('close', stop))) ?? {};
      },
    );

    app.post(
      `${base}/:id/moves`,
      { schema: { params: familyParams, body: gameBody }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: [requireAccount, childOnly] },
      async (req) => {
        const { id } = req.params;
        await mayStay(id, req.user!.id);
        return mp.move(id, req.user!.id, req.body);
      },
    );

    app.post(
      `${base}/:id/leave`,
      { schema: { params: familyParams }, config: { ...perMinute(TABLE_RATE_LIMITS.play), skipValidation: true }, preHandler: [requireAccount, childOnly] },
      async (req) => {
        const { id } = req.params;
        await chatFree(id);
        await mp.leave(id, req.user!.id);
        return { ok: true };
      },
    );
  }

  return MULTI_GAMES.map((g) => new GenericLobbyAdapter(g, mp));
}
