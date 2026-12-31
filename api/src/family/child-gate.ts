import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AppConfig } from '../config/env.js';
import { AppError } from '../plugins/errors.js';
import { assertNotPaused } from '../parental/supervision.js';

/**
 * What a child profile may do, decided for every request in one place: a child's session reaches only the routes
 * listed here, each an exact `METHOD /route`, and is refused everything else, so a route added later is closed to
 * children until someone decides it belongs. A child learns (lessons, practice, stories read aloud, riddles, proverbs,
 * the alphabet, the dictionary, their garden, streaks, XP, badges, looks they own, games on one phone, and games with a
 * code where nobody writes to anyone: their own family's, or, once a parent allows it, anyone's open one, where they stay
 * nameless) and never talks to anyone else: no chat, friends, posts, letters, games with writing, boards, profiles,
 * uploads, gifts, shop or analytics. Those games are played on paths of their own, never the online games' routes.
 *
 * A child's session is for the phone app alone, so any request from a browser (which always says its origin) is
 * refused too; outside production a developer's own machine may run the phone app in a browser.
 */
export const CHILD_ROUTES: ReadonlySet<string> = new Set([
  // the session itself, the parent's limits, and the account's own settings that are not published
  'GET /me',
  'PATCH /me',
  'POST /me/usage',
  'GET /me/today',
  'GET /me/daily-goal',
  'PUT /me/daily-goal',
  'POST /me/devices',
  'POST /me/devices/heartbeat',
  'POST /me/devices/remove',
  'GET /books/road',
  'GET /books/road/back',
  'GET /books/road/:chapter',
  'GET /status',
  'GET /art/overrides',
  'GET /reactions',
  // the season's look the app wears, which says nothing about anyone
  'GET /events/active',
  // the child's side of the family: who is in it, and the way back to the parent on their phone; nothing for sale, nor asks for it
  'GET /me/family',
  'POST /auth/child/return',
  // lessons, the course map and the placement and jump tests
  'GET /courses',
  'GET /courses/:id/map',
  'GET /courses/:courseId/skill-strength',
  'POST /courses/:courseId/jump',
  'POST /courses/:courseId/placement',
  'POST /placement/:sessionId/answer',
  'GET /lessons/:id/session',
  'GET /sessions/:id',
  'POST /sessions/:id/answers',
  'PUT /sessions/:id/answers',
  'POST /sessions/:id/complete',
  'POST /sessions/:id/retry',
  'GET /skills/:id/grammar',
  // lessons downloaded to do offline, on a family plan, and the answers sent once back online
  'GET /offline/units/:id',
  'POST /offline/attempts',
  'GET /review/queue',
  // practice
  'GET /practice/due',
  'GET /practice/hub',
  'POST /practice/session',
  'GET /practice/sessions/:id',
  'POST /practice/sessions/:id/answers',
  'PUT /practice/sessions/:id/answers',
  'POST /practice/sessions/:id/complete',
  'POST /practice/sessions/:id/retry',
  // stories read aloud
  'GET /stories',
  'GET /stories/library',
  'GET /stories/categories',
  'GET /stories/:idOrSlug',
  'PUT /stories/:id/progress',
  'PUT /stories/:id/bookmark',
  'DELETE /stories/:id/bookmark',
  'GET /me/stories',
  // the road certificate, under the name the parent gave the profile
  'GET /me/certificate',
  'POST /me/certificate',
  'PATCH /me/certificate',
  'GET /certificates/:code',
  'GET /certificates/:code/pdf',
  // riddles and proverbs
  'GET /riddles',
  'GET /riddles/daily',
  'GET /riddles/:slug',
  'POST /riddles/:slug/guess',
  'POST /riddles/:slug/hint',
  'POST /riddles/:slug/reveal',
  'GET /proverbs',
  'GET /proverbs/:slug',
  'POST /proverbs/rounds',
  'GET /proverbs/rounds/open',
  'GET /proverbs/rounds/:id',
  'POST /proverbs/rounds/:id/answers',
  'POST /proverbs/rounds/:id/finish',
  'PUT /proverbs/rounds/:id/tries',
  // the alphabet and the dictionary
  'GET /alphabet/audio',
  'GET /dictionary/search',
  'GET /dictionary/word-of-day',
  'GET /dictionary/entries/:id',
  'PUT /dictionary/entries/:id/save',
  'DELETE /dictionary/entries/:id/save',
  'GET /me/saved-words',
  // their garden, watered from its well and grown, raised, tiled and dressed in looks with gems, which are never bought;
  // the rare trees and Zêr prices are refused to a child by the garden itself, and friends' gardens are not theirs to visit
  'GET /me/garden',
  'POST /me/garden/fetch',
  'POST /me/garden/water',
  'POST /me/garden/harvest',
  'POST /me/garden/buy',
  'POST /me/garden/raise',
  'POST /me/garden/wear',
  'POST /me/garden/tiles',
  'POST /me/garden/move',
  'POST /me/garden/open',
  'POST /me/garden/theme/buy',
  'POST /me/garden/theme',
  'POST /me/garden/gift',
  'POST /me/garden/give',
  'POST /me/garden/ask/swap',
  'POST /me/garden/make',
  'POST /me/garden/cart/load',
  'POST /me/garden/cart/unpack',
  'POST /me/garden/card',
  // learning together, inside the child's own family alone (together/service.ts asks family for anyone with a child)
  'GET /me/together',
  'GET /me/together/people',
  'POST /me/together/circles',
  'POST /me/together/circles/:id/ask',
  'POST /me/together/circles/:id/join',
  'POST /me/together/circles/:id/leave',
  'POST /me/together/circles/:id/claim',
  'POST /me/together/milestones/:id/cheer',
  // badges and the old achievements
  'GET /me/badges',
  'GET /me/badges/unseen',
  'POST /me/badges/seen',
  'GET /me/achievements',
  'GET /me/achievements/unseen',
  'POST /me/achievements/seen',
  // looks they own: the preset avatars, and wearing what is theirs
  'GET /cosmetics/avatars',
  'GET /me/inventory',
  'POST /me/inventory/refreshed/seen',
  'PUT /me/cosmetics/avatar',
  'PUT /me/cosmetics/background',
  'PUT /me/cosmetics/icon',
  'PUT /me/cosmetics/frame',
  'PUT /me/cosmetics/tag',
  'PUT /me/cosmetics/icon/visibility',
  // games played alone or passed round one phone
  'GET /games/availability',
  'GET /me/daily-plays',
  'GET /games/build-sentence/ladder',
  'GET /games/solo/open',
  'POST /games/solo/sessions',
  'GET /games/solo/sessions/:id',
  'POST /games/solo/sessions/:id/answers',
  'POST /games/solo/sessions/:id/begin',
  'GET /games/solo/sessions/:id/clips/:clip',
  'POST /games/solo/sessions/:id/finish',
  'POST /games/solo/sessions/:id/hints',
  'PUT /games/solo/sessions/:id/tries',
  'GET /games/who-am-i/couch',
  'POST /games/who-am-i/couch/deal',
  'GET /games/impostor/couch',
  'POST /games/impostor/couch/deck',
  'POST /games/colouring/finished',
  'GET /wordle/today',
  'POST /wordle/daily',
  'POST /wordle/practice',
  'POST /wordle/games/:id/guesses',
  'POST /wordle/games/:id/save',
  'GET /wordle/games/:id/hint',
  'POST /wordle/games/:id/give-up',
  'GET /wordle/stats',
  'POST /rhyme/training',
  'POST /rhyme/training/:id/guesses',
  'POST /rhyme/training/:id/hint',
  'POST /rhyme/training/:id/end',
  'POST /race',
  'POST /race/:id/finish',
  'GET /race/best',
  // games with a code where nobody writes to anyone, on the child's own phone: joined by code (play/routes.ts), then a
  // table game (mp/routes.ts), a word battle or a rhyme match (game/*-routes.ts); the quiz night's older paths stay
  'GET /me/code-games',
  'POST /me/code-games/join',
  'GET /me/code-games/mp/:id',
  'POST /me/code-games/mp/:id/moves',
  'POST /me/code-games/mp/:id/leave',
  'GET /me/code-games/wordle/:id',
  'POST /me/code-games/wordle/:id/guesses',
  'POST /me/code-games/wordle/:id/give-up',
  'POST /me/code-games/wordle/:id/leave',
  'GET /me/code-games/wordle/:id/results',
  'GET /me/code-games/rhyme/:id',
  'POST /me/code-games/rhyme/:id/submissions',
  'POST /me/code-games/rhyme/:id/leave',
  'GET /me/code-games/rhyme/:id/results',
  'POST /me/family/quiz/join',
  'GET /me/family/quiz/:id',
  'POST /me/family/quiz/:id/moves',
  'POST /me/family/quiz/:id/leave',
]);

/**
 * What a child's session may not begin while Hevalo rests for them, at their parent's bedtime or once the day's
 * minutes are used (403 PARENTAL_PAUSED, which the apps answer with their resting screen): a lesson, practice, a
 * placement or jump test, a game, a riddle or proverb, and reading a story on. A lesson or practice already under way
 * is finished, as the phone's resting screen waits for it, and a lesson played offline is still counted when sent;
 * everything the resting screen reads stays open. A download of lessons checks this itself, for every supervised
 * learner (offline/service.ts).
 */
export const RESTING_ROUTES: ReadonlySet<string> = new Set([
  'GET /lessons/:id/session',
  'POST /courses/:courseId/jump',
  'POST /courses/:courseId/placement',
  'POST /practice/session',
  'PUT /stories/:id/progress',
  'POST /riddles/:slug/guess',
  'POST /riddles/:slug/hint',
  'POST /riddles/:slug/reveal',
  'POST /proverbs/rounds',
  'POST /proverbs/rounds/:id/answers',
  'POST /proverbs/rounds/:id/finish',
  'PUT /proverbs/rounds/:id/tries',
  'POST /games/solo/sessions',
  'POST /games/solo/sessions/:id/answers',
  'POST /games/solo/sessions/:id/begin',
  'POST /games/solo/sessions/:id/finish',
  'POST /games/solo/sessions/:id/hints',
  'PUT /games/solo/sessions/:id/tries',
  'POST /games/who-am-i/couch/deal',
  'POST /games/impostor/couch/deck',
  'POST /wordle/daily',
  'POST /wordle/practice',
  'POST /wordle/games/:id/guesses',
  'POST /wordle/games/:id/save',
  'POST /rhyme/training',
  'POST /rhyme/training/:id/guesses',
  'POST /rhyme/training/:id/hint',
  'POST /rhyme/training/:id/end',
  'POST /race',
  'POST /race/:id/finish',
  'POST /me/code-games/join',
  'POST /me/code-games/mp/:id/moves',
  'POST /me/code-games/wordle/:id/guesses',
  'POST /me/code-games/rhyme/:id/submissions',
  'POST /me/family/quiz/join',
  'POST /me/family/quiz/:id/moves',
]);

/** 403 CHILD_PROFILE: a part of Hevalo a child profile does not have. */
export function childRefused(): AppError {
  return new AppError('CHILD_PROFILE', 403, 'this part of Hevalo is not for child profiles');
}

/** 403 CHILD_PROFILE_PHONE_ONLY: a child's profile is used in the phone app, never on the website. */
export function childPhoneOnly(): AppError {
  return new AppError('CHILD_PROFILE_PHONE_ONLY', 403, 'a child profile is used in the Hevalo phone app');
}

/** Whether a child's session may use this route (its pattern, not the address asked for). */
export function childMayUse(method: string, routeUrl: string | undefined): boolean {
  return routeUrl !== undefined && CHILD_ROUTES.has(`${method} ${routeUrl}`);
}

/** A developer's own machine, where the phone app may run in a browser outside production. */
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * Whether the request came from a browser: browsers say where a page is from on every request to another site, and
 * the phone app never does. Outside production a page on the developer's own machine counts as the phone.
 */
export function fromBrowser(req: FastifyRequest, config: Pick<AppConfig, 'NODE_ENV'>): boolean {
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || origin === '') return false;
  return config.NODE_ENV === 'production' || !LOCAL_ORIGIN.test(origin);
}

/**
 * The gate, as one deny-by-default hook before every route, like the activation gate: a request without a child's
 * session costs one comparison. It runs before the body is read, so a child hears the same refusal whatever they send.
 * A route that begins learning also asks whether Hevalo is resting for the child now (`RESTING_ROUTES`), so a bedtime
 * or a day's limit holds whatever the phone does.
 */
export function installChildGate(app: FastifyInstance, config: Pick<AppConfig, 'NODE_ENV'>): void {
  app.addHook('preValidation', async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.user?.child !== true) return;
    const refusal = fromBrowser(req, config) ? childPhoneOnly() : childMayUse(req.method, req.routeOptions.url) ? null : childRefused();
    if (refusal) {
      await reply.code(refusal.statusCode).send({ code: refusal.code, message: refusal.message, requestId: req.id });
      return;
    }
    if (RESTING_ROUTES.has(`${req.method} ${req.routeOptions.url}`) && app.hasDecorator('db')) await assertNotPaused(app.db, req.user.id);
  });
}
