import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { zodRoutes } from '../plugins/zod-provider.js';
import { lowerUuid } from '../http/ids.js';
import {
  GAME_ACCESS,
  QUESTION_COUNTS,
  STORY_DIALECTS,
  STORY_GAME_MODES,
  STORY_LENGTHS,
  STORY_LEVELS,
  TEXT_DURING_OPTIONS,
  TIMER_PRESETS,
} from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { requireBirthMonth } from '../users/age.js';
import { assertParentalAllowed, requireParental } from '../parental/supervision.js';
import type { RoomBus } from '../realtime/bus.js';
import type { XpService } from '../xp/service.js';
import type { MilestoneRecorder } from '../achievements/service.js';
import type { FriendService } from '../friends/service.js';
import { TableNotifier } from '../table-games/notifier.js';
import { TABLE_RATE_LIMITS, perMinute, pollQuery, scheduleHousekeeping } from '../table-games/http.js';
import { STORY_GAME_ROOM_PREFIX } from './notify.js';
import { StoryGamesService } from './service.js';

declare module 'fastify' {
  interface FastifyInstance {
    /** Present when DATABASE_URL is configured. */
    storyGames: StoryGamesService;
  }
}

const idParam = z.object({ id: lowerUuid() });
const STATUSES = ['lobby', 'reading', 'question', 'reveal', 'finished', 'cancelled'] as const;

const createBody = z.object({
  mode: z.enum(STORY_GAME_MODES),
  storyId: lowerUuid().optional(),
  dialect: z.enum(STORY_DIALECTS).optional(),
  length: z.enum(STORY_LENGTHS).optional(),
  level: z.literal(STORY_LEVELS).optional(),
  questionCount: z.literal(QUESTION_COUNTS),
  timerSeconds: z.literal(TIMER_PRESETS),
  textDuring: z.enum(TEXT_DURING_OPTIONS).default('visible'),
  access: z.enum(GAME_ACCESS).default('friends'),
  skipReading: z.boolean().optional(),
  extraTime: z.boolean().optional(),
});

const joinBody = z.union([
  z.object({ code: z.string().min(1).max(40), extraTime: z.boolean().optional() }),
  z.object({ id: lowerUuid(), extraTime: z.boolean().optional() }),
]);

const settingsBody = z.object({
  storyId: lowerUuid().optional(),
  questionCount: z.literal(QUESTION_COUNTS).optional(),
  timerSeconds: z.literal(TIMER_PRESETS).optional(),
  textDuring: z.enum(TEXT_DURING_OPTIONS).optional(),
  access: z.enum(GAME_ACCESS).optional(),
});

const answerBody = z.object({ index: z.number().int().min(0).max(9), choice: z.number().int().min(0).max(3) });
const indexBody = z.object({ index: z.number().int().min(0).max(9) });
const advanceBody = z.object({
  from: z.object({ status: z.enum(STATUSES), index: z.number().int().min(0).max(9) }),
});
const removeBody = z.object({ seat: z.number().int().min(1).max(100) });
const extraTimeBody = z.object({ on: z.boolean() });

export interface StoryGameRouteDeps {
  /** the realtime room bus: wakes a game's long-polls on every instance */
  bus: RoomBus | null;
  xp: XpService;
  milestones?: Pick<MilestoneRecorder, 'recordStreak'>;
  /** blocks part a blocked pair in the lobbies they share */
  friends?: FriendService;
}

/**
 * Story games (contract §A3). Every route is members-only: anyone else, and a player the host removed, gets the same
 * 404 as a missing game. Creating and joining need a birth month.
 *
 * `GET /story-games/:id?v=` is a long-poll: it answers at once if the game is past version `v`, else when it moves (or
 * after 20 s). Every action answers with the caller's new view, so solo games never poll.
 *
 * `GET /story-games/options` (`canHostOpen`) says whether setup offers "Open"; it is this feature's rule, read only by
 * its setup screen.
 */
export function registerStoryGameRoutes(server: FastifyInstance, deps: StoryGameRouteDeps): StoryGamesService {
  const app = zodRoutes(server);
  const notifier = new TableNotifier(deps.bus, app.log, { roomPrefix: STORY_GAME_ROOM_PREFIX });
  const games = new StoryGamesService(app.db, {
    notifier,
    xp: deps.xp,
    milestones: deps.milestones,
    log: app.log,
    publicUrl: (k) => (app.storage ? app.storage.publicUrl(k) : null),
  });

  // a block parts the pair in the lobbies they share — after it commits
  deps.friends?.onBlocked((blocker, blocked) => games.onBlock(blocker, blocked));

  // for what this process does to games outside these routes (an account
  // closed now takes its player out through here, waking everyone's polls)
  app.decorate('storyGames', games);

  // On shutdown Fastify waits for requests in flight before it closes; a
  // waiting poll would hold that up for 20 s. They are answered first.
  app.addHook('preClose', async () => games.close());

  scheduleHousekeeping(server, 'story game sweep', () => games.housekeeping());

  app.get('/story-games/options', { preHandler: requireAccount }, async (req) => games.options(req.user!.id));

  app.get('/story-games/active', { preHandler: requireAccount }, async (req) => ({ games: await games.active(req.user!.id) }));

  app.get('/story-games/history', { preHandler: requireAccount }, async (req) => ({
    progress: await games.history(req.user!.id),
  }));

  app.post(
    '/story-games',
    { schema: { body: createBody }, config: perMinute(TABLE_RATE_LIMITS.create), preHandler: [requireAccount, requireBirthMonth] },
    async (req, reply) => {
      // a story read alone is learning; one with other people is an online game a parent may have switched off
      if (req.body.mode !== 'solo') await assertParentalAllowed(app.db, req.user!.id, 'games');
      const view = await games.create(req.user!.id, req.body);
      return reply.code(201).send(view);
    },
  );

  app.post(
    '/story-games/join',
    { schema: { body: joinBody }, config: perMinute(TABLE_RATE_LIMITS.join), preHandler: [requireAccount, requireBirthMonth, requireParental('games')] },
    async (req) => {
      const { body } = req;
      const target = 'code' in body ? { code: body.code } : { id: body.id };
      return games.join(req.user!.id, target, { extraTime: body.extraTime });
    },
  );

  app.get(
    '/story-games/:id',
    { schema: { params: idParam, querystring: pollQuery }, config: perMinute(TABLE_RATE_LIMITS.poll), preHandler: requireAccount },
    async (req) => {
      const { id } = req.params;
      const { v } = req.query;
      // the client giving up (closed tab, aborted request) frees its slot at once
      const view = await games.poll(id, req.user!.id, v, (stop) => req.raw.once('close', stop));
      return view ?? {};
    },
  );

  app.get(
    '/story-games/:id/story',
    { schema: { params: idParam }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: requireAccount },
    async (req, reply) => {
      const { id } = req.params;
      const { story, frozen } = await games.story(id, req.user!.id);
      // The game's own copy never changes: the browser may keep it for the
      // game. Before there is one (the lobby) the host can still pick another
      // story at this same address, so the live one is fetched afresh each time.
      reply.header('cache-control', frozen ? 'private, max-age=3600' : 'private, no-cache');
      return story;
    },
  );

  app.patch(
    '/story-games/:id/settings',
    { schema: { params: idParam, body: settingsBody }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: requireAccount },
    async (req) => games.updateSettings(req.params.id, req.user!.id, req.body),
  );

  // a POST with nothing to send: the id in the path is all there is to check
  const bodiless = () => ({
    config: { ...perMinute(TABLE_RATE_LIMITS.play), skipValidation: true },
    schema: { params: idParam },
    preHandler: requireAccount,
  });

  app.post('/story-games/:id/start', bodiless(), async (req) => games.start(req.params.id, req.user!.id));

  app.post('/story-games/:id/done-reading', bodiless(), async (req) => games.doneReading(req.params.id, req.user!.id));

  app.post('/story-games/:id/leave', bodiless(), async (req) => {
    await games.leave(req.params.id, req.user!.id);
    return { ok: true };
  });

  app.post(
    '/story-games/:id/answers',
    { schema: { params: idParam, body: answerBody }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: requireAccount },
    async (req) => {
      // when the answer arrived, before anything is awaited
      const receipt = Date.now();
      const { index, choice } = req.body;
      return games.answer(req.params.id, req.user!.id, index, choice, receipt);
    },
  );

  app.post(
    '/story-games/:id/continue',
    { schema: { params: idParam, body: indexBody }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: requireAccount },
    async (req) => games.continueAfter(req.params.id, req.user!.id, req.body.index),
  );

  app.post(
    '/story-games/:id/advance',
    { schema: { params: idParam, body: advanceBody }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: requireAccount },
    async (req) => games.advanceByHost(req.params.id, req.user!.id, req.body.from),
  );

  app.post(
    '/story-games/:id/remove',
    { schema: { params: idParam, body: removeBody }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: requireAccount },
    async (req) => games.remove(req.params.id, req.user!.id, req.body.seat),
  );

  app.post(
    '/story-games/:id/extra-time',
    { schema: { params: idParam, body: extraTimeBody }, config: perMinute(TABLE_RATE_LIMITS.play), preHandler: requireAccount },
    async (req) => games.setExtraTime(req.params.id, req.user!.id, req.body.on),
  );

  return games;
}
