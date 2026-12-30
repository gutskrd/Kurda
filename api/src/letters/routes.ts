import type { FastifyInstance, FastifyRequest } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { LANDINGS_MAX, LETTERS_PAGE_MAX, LETTER_MAX } from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { requireBirthMonth } from '../users/age.js';
import { requireUnrestricted } from '../moderation/restrictions.js';
import { requireParental, requireSwitchOn } from '../parental/supervision.js';
import type { LetterService } from './service.js';
import { forOlderApps } from './older-apps.js';
import { registerLetterWidgetRoutes } from './widget-routes.js';
import { LetterWidgetService } from './widget.js';

const threadParam = z.object({ threadId: lowerUuid() });
/** A bird to choose, paid in Zêr or in gems when it is not free. */
const birdBody = z.object({ bird: z.number().int().min(0).max(99), currency: z.enum(['zer', 'gewher']).default('zer') });
// A little room over the letter's limit, since the service counts after trimming and names the rule broken; decor is
// checked in the service as the apps check it (checkLetterDecor), so here it only has to be present or not.
const letterBody = z.object({ body: z.string().min(1).max(LETTER_MAX + 200), decor: z.unknown().optional() });
// Apps that read `landings` and report what they landed send `landings=1`; without it the request is from an older build.
const homeQuery = z.object({ landings: z.string().optional() });
const landedBody = z.object({ letterIds: z.array(lowerUuid()).min(1).max(LANDINGS_MAX) });
// Without either, every letter, as builds from before paging read it.
const threadQuery = z.object({ before: lowerUuid().optional(), limit: z.coerce.number().int().min(1).max(LETTERS_PAGE_MAX).optional() });

/** The key an app sent a letter under (`Idempotency-Key`), or none, so a resend finds the letter already sent. */
function idempotencyKey(req: FastifyRequest): string | null {
  const raw = req.headers['idempotency-key'];
  return typeof raw === 'string' && /^[\x21-\x7e]{1,64}$/.test(raw) ? raw : null;
}

/**
 * Letters by bird (letters/service.ts):
 *
 *   GET    /letters                      your bird, a bird at your window, the birds out, letters to land, your pen pals
 *   POST   /letters/landed               the window showed these letters land (or your bird home by itself)
 *   GET    /letters/bird                 your bird alone
 *   POST   /letters/bird                 choose your bird: free the first time, Zêr or gems after
 *   POST   /letters/out                  send your bird out to somebody new
 *   DELETE /letters/out                  call your bird back (404 BIRD_ANSWERED with its correspondence, or NO_BIRD_OUT)
 *   POST   /letters/call                 call a waiting bird to your window, with its letter
 *   POST   /letters/visitor              answer the bird at your window; it carries your letter home
 *   DELETE /letters/visitor              send the bird at your window on its way
 *   GET    /letters/threads/:threadId    a correspondence, its shown letters marked read (they still land once); ?limit=
 *                                         the newest that many, ?before=<letter> the ones before it
 *   POST   /letters/threads/:threadId    write back
 *   POST   /letters/threads/:threadId/end  say goodbye
 *
 * The three sends take `{ body, decor? }` (shared/src/letter-paper.ts), with no drawing on a first letter to a
 * stranger, and keep the `Idempotency-Key` so a resend after a lost reply is the letter already sent. Letters are
 * reported through POST /reports (type 'letter'). Writing and calling need a birth month (it sets the band) and no
 * chat mute; the page needs only an account so it can explain. A visiting bird can always be sent on. Widget routes
 * are in widget-routes.ts.
 */
export function registerLetterRoutes(server: FastifyInstance, letters: LetterService): void {
  const app = zodRoutes(server);
  // phone builds from before the golden bird are sent a bird they can draw in its place
  app.addHook('preSerialization', async (req, _reply, payload) => forOlderApps(req, payload));

  // not while a parent has letters switched off; what arrives meanwhile waits for when they are on again
  app.get('/letters', { schema: { querystring: homeQuery }, preHandler: [requireAccount, requireSwitchOn('letters')] }, async (req) =>
    letters.home(req.user!.id, { legacyWindow: req.query.landings !== '1' }),
  );

  // asking twice changes nothing, and an id that is not one of yours is passed over: always 204
  app.post(
    '/letters/landed',
    { schema: { body: landedBody }, config: { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } }, preHandler: requireAccount },
    async (req, reply) => {
      await letters.landed(req.user!.id, req.body.letterIds);
      return reply.code(204).send();
    },
  );

  // yours even while a parent has letters switched off: it says nothing of anybody else
  app.get('/letters/bird', { preHandler: requireAccount }, async (req) => letters.bird(req.user!.id));

  // the service says which birds there are, and takes the payment for a new one
  app.post(
    '/letters/bird',
    { schema: { body: birdBody }, config: { rateLimit: { max: 10, windowMs: 60_000, per: 'user-or-ip' as const } }, preHandler: requireAccount },
    async (req) => letters.chooseBird(req.user!.id, req.body.bird, req.body.currency),
  );

  app.post(
    '/letters/out',
    {
      schema: { body: letterBody },
      config: { rateLimit: { max: 10, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('chat'), requireParental('letters')],
    },
    async (req) => letters.sendOut(req.user!.id, req.body.body, req.body.decor, { key: idempotencyKey(req) }),
  );

  app.delete('/letters/out', { preHandler: requireAccount }, async (req, reply) => {
    const done = await letters.recall(req.user!.id);
    if (done.recalled) return reply.code(204).send();
    // not out: the window reads the page again, and lands the answer if one came meanwhile
    if (done.answeredIn) throw new AppError('BIRD_ANSWERED', 404, 'your bird was answered before it could be called back', { threadId: done.answeredIn });
    throw new AppError('NO_BIRD_OUT', 404, 'your bird is not out');
  });

  // nothing is sent with a call: the server chooses the bird, the one that has waited longest
  app.post(
    '/letters/call',
    {
      config: { skipValidation: true, rateLimit: { max: 10, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('chat'), requireParental('letters')],
    },
    async (req) => ({ visitor: await letters.call(req.user!.id) }),
  );

  app.post(
    '/letters/visitor',
    {
      schema: { body: letterBody },
      config: { rateLimit: { max: 10, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('chat'), requireParental('letters')],
    },
    async (req) => letters.answer(req.user!.id, req.body.body, req.body.decor, { key: idempotencyKey(req) }),
  );

  app.delete('/letters/visitor', { preHandler: requireAccount }, async (req, reply) => {
    const sent = await letters.sendOn(req.user!.id);
    return reply.code(sent ? 204 : 404).send();
  });

  app.get('/letters/threads/:threadId', { schema: { params: threadParam, querystring: threadQuery }, preHandler: [requireAccount, requireSwitchOn('letters')] }, async (req) =>
    letters.thread(req.user!.id, req.params.threadId, req.query),
  );

  app.post(
    '/letters/threads/:threadId',
    {
      schema: { params: threadParam, body: letterBody },
      config: { rateLimit: { max: 10, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('chat'), requireParental('letters')],
    },
    async (req) => {
      const { body, decor } = req.body;
      return { letter: await letters.reply(req.user!.id, req.params.threadId, body, decor, { key: idempotencyKey(req) }) };
    },
  );

  // nothing is sent with a goodbye
  app.post('/letters/threads/:threadId/end', { schema: { params: threadParam }, config: { skipValidation: true }, preHandler: requireAccount }, async (req, reply) => {
    await letters.end(req.user!.id, req.params.threadId);
    return reply.code(204).send();
  });

  registerLetterWidgetRoutes(server, new LetterWidgetService(app.db));
}
