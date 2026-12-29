import type { FastifyInstance, FastifyRequest } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { DECLINE_REASONS, MAX_INVITEES_PER_REQUEST, PLAY_CARDS_PER_READ, PLAY_GAMES } from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { requireBirthMonth } from '../users/age.js';
import { requireParental } from '../parental/supervision.js';
import type { XpService } from '../xp/service.js';
import type { FriendService } from '../friends/service.js';
import { WordleBattleService } from '../game/wordle-battle-service.js';
import { RhymeMatchService } from '../game/rhyme-match-service.js';
import type { PlayEvents } from './events.js';
import { gameNotFound } from './errors.js';
import { PlayService, type PlayDeps } from './service.js';
import { WordleBattleAdapter } from './adapters/wordle-battle.js';
import { RhymeMatchAdapter } from './adapters/rhyme-match.js';
import { StoriesAdapter, type StoryGamesPort } from './adapters/stories.js';
import type { PlayAdapter } from './types.js';
import { dailyPlayFor } from '../plus/daily-play.js';

/** How often the games close idle lobbies, end games that are over, and invites expire. */
export const PLAY_SWEEP_MS = 30_000;

const game = z.enum(PLAY_GAMES);
const userIds = z.array(lowerUuid()).min(1).max(MAX_INVITEES_PER_REQUEST);
const lobbyParams = z.object({ game, lobbyId: lowerUuid() });
const inviteParam = z.object({ id: lowerUuid() });
// `cards=<game>:<lobbyId>,…`, as shared `playCardsPath` writes it
const cardsQuery = z.object({
  cards: z
    .string()
    .transform((list) => list.split(',').map((ref) => ({ game: ref.slice(0, ref.lastIndexOf(':')), lobbyId: ref.slice(ref.lastIndexOf(':') + 1) })))
    .pipe(z.array(lobbyParams).min(1).max(PLAY_CARDS_PER_READ)),
});

const createBody = z.object({
  game,
  /** the game's own presets; each game checks them (400 BAD_SETTINGS) */
  settings: z.record(z.string(), z.unknown()).default({}),
  invite: z.array(lowerUuid()).max(MAX_INVITEES_PER_REQUEST).optional(),
  chat: z.union([z.object({ userId: lowerUuid() }), z.object({ groupId: lowerUuid() })]).optional(),
});
const inviteBody = z.object({ game, lobbyId: lowerUuid(), userIds });
// The reason and the body are optional: a bare POST is a plain "not now".
const declineBody = z.object({ reason: z.enum(DECLINE_REASONS).optional() }).nullish();
/** A code as typed or pasted; `normalizeJoinCode` handles spaces, dashes and Arabic-script digits. */
const joinBody = z.object({ code: z.string().min(1).max(32) });

export interface PlayRouteDeps {
  events: PlayEvents;
  xp?: XpService;
  friends: Pick<FriendService, 'statusesBetween'>;
  inbox: PlayDeps['inbox'];
  chat: PlayDeps['chat'];
  groupChat: PlayDeps['groupChat'];
  groups: PlayDeps['groups'];
  /** The story games service; without it Stories cannot be played through invites. */
  stories?: StoryGamesPort;
  /** the multiplayer learning games, one adapter each over the generic engine (mp/routes.ts) */
  multiplayer?: readonly PlayAdapter[];
  pushes?: PlayDeps['pushes'];
}

/**
 * Inviting friends to any online game, chat game cards, and playing again (@kurda/shared `play`). Every route that
 * starts or joins a game or reaches someone else needs a birth month on record.
 */
export function registerPlayRoutes(server: FastifyInstance, deps: PlayRouteDeps): PlayService {
  const app = zodRoutes(server);
  const publicUrl = (k: string): string | null => (app.storage ? app.storage.publicUrl(k) : null);
  const adapters: PlayAdapter[] = [
    new WordleBattleAdapter(
      new WordleBattleService(app.db, {
        xp: deps.xp,
        publicUrl,
        onChange: (id, o) => deps.events.changed('wordle-battle', id, o),
      }),
    ),
    new RhymeMatchAdapter(
      new RhymeMatchService(app.db, {
        xp: deps.xp,
        publicUrl,
        onChange: (id, o) => deps.events.changed('rhyme-match', id, o),
      }),
    ),
  ];
  if (deps.stories) {
    adapters.push(new StoriesAdapter(app.db, deps.stories));
    // The story games report only that a game changed, not whether a card could show it, so every change reaches the
    // group room; pass `{ card: false }` for moves once the service can tell them apart.
    deps.stories.onChange((id) => deps.events.changed('stories', id));
  }
  // Every multiplayer learning game reports its own changes to the play layer (mp/service.ts).
  adapters.push(...(deps.multiplayer ?? []));
  const play = new PlayService(app.db, {
    adapters,
    events: deps.events,
    friends: deps.friends,
    inbox: deps.inbox,
    chat: deps.chat,
    groupChat: deps.groupChat,
    groups: deps.groups,
    log: app.log,
    publicUrl,
    dailyPlay: dailyPlayFor(server),
    pushes: deps.pushes,
  });

  /** Makes a lobby with the host in it, posts its card where it was started, and asks friends. */
  app.post(
    '/play/lobbies',
    { schema: { body: createBody }, config: { rateLimit: { max: 20, windowMs: 60_000 } }, preHandler: [requireAccount, requireBirthMonth, requireParental('games')] },
    async (req, reply) => {
      const body = req.body;
      const created = await play.createLobby(req.user!.id, body);
      return reply.code(201).send(created);
    },
  );

  /** Ask friends into your lobby: always ok, with how many were asked. */
  app.post(
    '/play/invites',
    { schema: { body: inviteBody }, config: { rateLimit: { max: 20, windowMs: 60_000 } }, preHandler: [requireAccount, requireBirthMonth, requireParental('games')] },
    async (req) => {
      const body = req.body;
      const { invited } = await play.invite(req.user!.id, body.game, body.lobbyId, body.userIds);
      return { ok: true, invited };
    },
  );

  /**
   * Joins any game by a code a friend shared, returning the game and lobby to open. Ten tries a minute, as for story
   * games' own join, so codes cannot be walked through.
   */
  app.post(
    '/play/join',
    { schema: { body: joinBody }, config: { rateLimit: { max: 10, windowMs: 60_000 } }, preHandler: [requireAccount, requireBirthMonth, requireParental('games')] },
    async (req) => play.joinByCode(req.user!.id, req.body.code),
  );

  // A child's profile joins by code here alone (family/child-gate.ts), only a game where nobody writes to anyone, by the
  // same join rule: its family's friends game, or an open one once its parent says yes (play/access.ts).
  const childOnly = async (req: FastifyRequest): Promise<void> => {
    if (req.user?.child !== true) throw gameNotFound();
  };
  app.get('/me/code-games', { preHandler: [requireAccount, childOnly] }, async (req) => play.codeGamesAllowed(req.user!.id));
  app.post(
    '/me/code-games/join',
    { schema: { body: joinBody }, config: { rateLimit: { max: 10, windowMs: 60_000 } }, preHandler: [requireAccount, childOnly] },
    async (req) => play.joinByCode(req.user!.id, req.body.code, { chatFree: true }),
  );

  /** The banners to show, and your list of answers to your own invites. */
  app.get('/play/invites', { preHandler: requireAccount }, async (req) => play.lists(req.user!.id));

  /** Yes: into the lobby (the game's own join). Saying yes twice is one yes. */
  app.post(
    '/play/invites/:id/accept',
    { schema: { params: inviteParam }, config: { skipValidation: true, rateLimit: { max: 30, windowMs: 60_000 } }, preHandler: [requireAccount, requireBirthMonth, requireParental('games')] },
    async (req) => play.accept(req.user!.id, req.params.id),
  );

  /** "Not now", with a preset reason, never free text. */
  app.post(
    '/play/invites/:id/decline',
    { schema: { params: inviteParam, body: declineBody }, preHandler: requireAccount },
    async (req) => {
      const reason = req.body?.reason ?? null;
      await play.decline(req.user!.id, req.params.id, reason);
      return { ok: true };
    },
  );

  /** The host takes an invite back. */
  app.delete('/play/invites/:id', { schema: { params: inviteParam }, preHandler: requireAccount }, async (req) => {
    await play.cancel(req.user!.id, req.params.id);
    return { ok: true };
  });

  /** Every game is friendly; older app builds still send the lobby's old Rated toggle, which changes nothing. */
  app.put(
    '/play/:game/:lobbyId/rated',
    { schema: { params: lobbyParams, body: z.object({}) }, config: { rateLimit: { max: 30, windowMs: 60_000 } }, preHandler: requireAccount },
    async () => ({ ok: true, rated: false }),
  );

  /** A game card's live state, as the viewer may see it ('unavailable' otherwise). */
  app.get('/play/cards/:game/:lobbyId', { schema: { params: lobbyParams }, preHandler: requireAccount }, async (req) => {
    const p = req.params;
    return play.card(req.user!.id, p.game, p.lobbyId);
  });

  /** A chat's game cards in one read, in the order asked, each as the viewer may see it. */
  app.get('/play/cards', { schema: { querystring: cardsQuery }, preHandler: requireAccount }, async (req) => ({
    cards: await play.cards(req.user!.id, req.query.cards),
  }));

  /** Where playing again stands: offers, the next game once there is one, the running score. */
  app.get('/play/:game/:lobbyId/rematch', { schema: { params: lobbyParams }, preHandler: requireAccount }, async (req) => {
    const p = req.params;
    return play.rematchState(req.user!.id, p.game, p.lobbyId);
  });

  /** Play again: offer a rematch (two players), or open the next round (the host of more). */
  app.post(
    '/play/:game/:lobbyId/rematch',
    { schema: { params: lobbyParams }, config: { skipValidation: true, rateLimit: { max: 30, windowMs: 60_000 } }, preHandler: [requireAccount, requireBirthMonth, requireParental('games')] },
    async (req) => {
      const p = req.params;
      return play.offerRematch(req.user!.id, p.game, p.lobbyId);
    },
  );

  /** No thanks, or leaving the results: a rematch offer is off. */
  app.delete('/play/:game/:lobbyId/rematch', { schema: { params: lobbyParams }, preHandler: requireAccount }, async (req) => {
    const p = req.params;
    return play.declineRematch(req.user!.id, p.game, p.lobbyId);
  });

  // Idle lobbies, finished games and expired invites are also closed on a timer, not only when someone looks.
  let sweeping: Promise<void> = Promise.resolve();
  const sweep = setInterval(() => {
    sweeping = play.sweep().catch((err) => app.log.warn({ err }, 'play sweep failed'));
  }, PLAY_SWEEP_MS);
  app.addHook('onClose', async () => {
    clearInterval(sweep);
    // The database is closed after this, so a sweep that has begun is waited for.
    await sweeping;
    deps.events.close();
  });

  return play;
}
