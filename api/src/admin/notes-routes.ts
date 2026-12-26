import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { STAFF_NOTE_KINDS, STAFF_NOTE_MAX, STAFF_NOTES_PER_PERSON } from '@kurda/shared';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import type { NoteReader, StaffNoteService } from './notes.js';
import { requestAccess, requirePermission } from './permissions.js';

const kind = z.enum(STAFF_NOTE_KINDS);
const body = z.string().trim().min(1).max(STAFF_NOTE_MAX);
const byId = z.object({ id: lowerUuid() });
const listQuery = z.object({
  kind: kind.optional(),
  person: lowerUuid().optional(),
  q: z.string().trim().max(100).optional(),
  offset: z.coerce.number().int().min(0).max(100_000).optional(),
});

async function readerOf(req: FastifyRequest): Promise<NoteReader> {
  const access = await requestAccess(req);
  return { id: req.user!.id, owner: access.owner, people: access.permissions.includes('users.view') };
}

/** The console's notes. A note about an account asks for the right to look accounts up as well. */
export function registerNoteRoutes(server: FastifyInstance, notes: StaffNoteService): void {
  const app = zodRoutes(server);
  const writers = [requireAuth, requirePermission('notes.use')];
  const noPeople = (reply: FastifyReply) => reply.code(403).send({ code: 'FORBIDDEN', message: 'insufficient permissions' });
  const missing = (reply: FastifyReply) => reply.code(404).send({ code: 'NOT_FOUND', message: 'this note is no longer there' });
  const notYours = (reply: FastifyReply) => reply.code(403).send({ code: 'NOT_YOURS', message: 'only whoever wrote a note may change it' });

  app.get('/admin/notes', { schema: { querystring: listQuery }, preHandler: writers }, async (req, reply) => {
    const reader = await readerOf(req);
    const { person, ...rest } = req.query;
    if (person && !reader.people) return noPeople(reply);
    return notes.list(reader, { ...rest, personId: person });
  });

  app.post('/admin/notes', { schema: { body: z.object({ kind, body, personId: lowerUuid().optional() }) }, preHandler: writers }, async (req, reply) => {
    const reader = await readerOf(req);
    if (req.body.personId && !reader.people) return noPeople(reply);
    const res = await notes.write(reader, req.body);
    if (res.ok) return reply.code(201).send(res.note);
    if (res.reason === 'nobody') return reply.code(404).send({ code: 'NOT_FOUND', message: 'this account is no longer there' });
    return reply.code(409).send({ code: 'NOTES_FULL', message: `you have ${STAFF_NOTES_PER_PERSON} notes; delete an old one first` });
  });

  app.patch(
    '/admin/notes/:id',
    {
      schema: {
        params: byId,
        body: z.object({ body: body.optional(), kind: kind.optional(), pinned: z.boolean().optional() }).refine((b) => Object.values(b).some((v) => v !== undefined), 'nothing to change'),
      },
      preHandler: writers,
    },
    async (req, reply) => {
      const res = await notes.change(await readerOf(req), req.params.id, req.body);
      if (res === 'missing') return missing(reply);
      return res === 'not-yours' ? notYours(reply) : res;
    },
  );

  app.delete('/admin/notes/:id', { schema: { params: byId }, preHandler: writers }, async (req, reply) => {
    const res = await notes.remove(await readerOf(req), req.params.id);
    if (res === 'missing') return missing(reply);
    return res === 'not-yours' ? notYours(reply) : reply.code(204).send();
  });
}
