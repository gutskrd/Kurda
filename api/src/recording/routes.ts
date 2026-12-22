/**
 * Recording by person: everything each voice of the course says, in course order, for the admin page.
 *
 *   GET /admin/recording/people           one entry per voice (plan characters, uncast conversation parts, a narrator
 *                                         per variety) with recorded and remaining counts by variety, the caller's
 *                                         linked voices (`mine`), and each road chapter's recording progress and
 *                                         whether it is online (content/road-chapters.ts)
 *   GET /admin/recording/people/:voice    that voice's lines a page at a time (`?cursor=`), filtered by
 *                                         `?dialect=kmr|ckb` and `?status=todo|done|all`, each with its take key,
 *                                         meaning, where it is said and whether published, the line before, and its take
 *
 * Read-only: takes go to the studio's upload routes (PUT /admin/lesson-audio, PUT /admin/alphabet/audio) with the
 * voice's speaker and a lip-sync timeline, filed and audited as any take. Access rules are in recording/access.ts.
 */
import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { requireAuth } from '../plugins/auth.js';
import { requireOneOf } from '../admin/permissions.js';
import { AppError } from '../plugins/errors.js';
import { roadChapters } from '../content/road-chapters.js';
import { recordingPeople, visibleVoices } from './access.js';
import { voiceLinks } from './links.js';
import { VOICE_ID, isRecorded, linesFor, pageAfter, sectionsOf, tally, type ScriptLine } from './script.js';
import type { RecordingPeopleOptions } from './service.js';

/** The most lines one page holds: a voice's whole script is a few pages of this. */
export const LINES_PAGE_MAX = 500;
const LINES_PAGE_DEFAULT = 200;

const voiceParams = z.object({ voice: z.string().regex(VOICE_ID) });
const linesQuery = z.object({
  dialect: z.enum(['kmr', 'ckb']).optional(),
  status: z.enum(['todo', 'done', 'all']).optional(),
  cursor: z.string().regex(/^\d{1,7}$/).optional(),
  limit: z.coerce.number().int().min(1).max(LINES_PAGE_MAX).optional(),
});

export function registerRecordingRoutes(server: FastifyInstance, options: RecordingPeopleOptions = {}): void {
  const app = zodRoutes(server);
  const service = recordingPeople(server, options);
  const canOpen = [requireAuth, requireOneOf('audio.listen', 'audio.record')];

  app.get('/admin/recording/people', { config: { skipValidation: true }, preHandler: canOpen }, async (req) => {
    const visible = await visibleVoices(req);
    const own = visible !== null;
    const [built, recorded, mine, links, chapters] = await Promise.all([
      service.script(),
      service.recordedKeys(),
      service.voicesOf(req.user!.id),
      // who records what is the team's to know, not each voice actor's
      own ? Promise.resolve(new Map()) : voiceLinks(app.db),
      // the road's chapters, each going online by itself once its last line is recorded
      roadChapters(app.db),
    ]);
    const done = (l: ScriptLine): boolean => isRecorded(l, recorded);
    const byVoice = new Map<string, ScriptLine[]>();
    for (const l of built.lines) {
      const list = byVoice.get(l.voice);
      if (list) list.push(l);
      else byVoice.set(l.voice, [l]);
    }
    return {
      people: built.people
        .filter((p) => visible === null || visible.includes(p.id))
        .map((p) => ({ ...p, ...tally(byVoice.get(p.id) ?? [], done), linked: links.get(p.id) ?? [] })),
      mine,
      /** the account works on only some voices: the page says so, rather than show a short list unexplained */
      ownVoicesOnly: own,
      chapters,
    };
  });

  app.get(
    '/admin/recording/people/:voice',
    { schema: { params: voiceParams, querystring: linesQuery }, preHandler: canOpen },
    async (req) => {
      const { voice } = req.params;
      const q = req.query;
      const [built, recorded] = await Promise.all([service.script(), service.recordedKeys()]);
      const person = built.people.find((p) => p.id === voice);
      if (!person) throw new AppError('NOT_FOUND', 404, 'nobody records that voice');
      const visible = await visibleVoices(req);
      if (visible !== null && !visible.includes(voice)) throw new AppError('NOT_YOUR_VOICE', 403, 'that voice is not one you work on');
      const done = (l: ScriptLine): boolean => isRecorded(l, recorded);
      const theirs = linesFor(built.lines, { voice, dialect: q.dialect ?? null }, done);
      const matching = q.status && q.status !== 'all' ? linesFor(theirs, { voice, status: q.status }, done) : theirs;
      const page = pageAfter(matching, q.cursor === undefined ? null : Number(q.cursor), q.limit ?? LINES_PAGE_DEFAULT);
      const takes = await service.takes(page.lines);
      return {
        person: { ...person, ...tally(theirs, done) },
        lines: page.lines.map((l) => ({ ...l, take: takes.get(l.id) ?? null })),
        next: page.next === null ? null : String(page.next),
        total: matching.length,
        sections: sectionsOf(theirs, done),
      };
    },
  );
}
