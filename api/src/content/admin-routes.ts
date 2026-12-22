import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { LESSON_LIST_MAX, type ContentAdminService, type ExerciseInput } from './admin-service.js';
import type { ContentStatus } from './workflow.js';
import { silentListeningMessage } from '../lessonaudio/publish-guard.js';
import { requirePermission } from '../admin/permissions.js';

const idParam = z.object({ id: lowerUuid() });

const EXERCISE_TYPES = ['multiple_choice', 'translate', 'match_pairs', 'listening', 'speaking', 'writing', 'conversation'] as const;

const createBody = z.object({
  skillId: lowerUuid(),
  position: z.number().int().min(1),
  titleKu: z.string().min(1).max(200),
  titleEn: z.string().min(1).max(200),
});

const listQuery = z.object({
  status: z.enum(['draft', 'in_review', 'published', 'archived', 'all'] as const satisfies ReadonlyArray<ContentStatus | 'all'>).optional(),
  course: z.string().regex(/^[a-z0-9-]{2,64}$/).optional(),
  q: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(LESSON_LIST_MAX).optional(),
});

const updateBody = z.object({
  titleKu: z.string().min(1).max(200),
  titleEn: z.string().min(1).max(200),
  lockVersion: z.number().int().min(0),
  exercises: z
    .array(
      z.object({
        position: z.number().int().min(1),
        type: z.enum(EXERCISE_TYPES),
        payload: z.unknown(),
      }),
    )
    .max(50),
});

/** Admin content management: draft→review→publish with optimistic locking. */
export function registerContentAdminRoutes(
  server: FastifyInstance,
  content: ContentAdminService,
): void {
  const app = zodRoutes(server);
  const guard = { preHandler: [requireAuth, requirePermission('content.edit')] };
  const guardNoValidation = { config: { skipValidation: true }, preHandler: guard.preHandler };

  /**
   * The lessons (one row per slot, its newest version), the skills a new one can go in, and the courses, so the panel
   * lists lessons by title. `status` filters on the newest version (`all` includes archived slots, otherwise left out);
   * `course` keeps one course's lessons by slug; `q` matches titles or an id.
   */
  app.get('/admin/content/lessons', { schema: { querystring: listQuery }, preHandler: guard.preHandler }, async (req) => {
    const q = req.query;
    const [list, skills, courses] = await Promise.all([
      content.listLessons({ status: q.status, course: q.course, q: q.q, limit: q.limit }),
      content.skillOptions(),
      content.courseOptions(),
    ]);
    return { ...list, skills, courses };
  });

  app.post('/admin/content/lessons', { schema: { body: createBody }, preHandler: guard.preHandler }, async (req, reply) => {
    const b = req.body;
    const res = await content.createDraft(b.skillId, b.position, b.titleKu, b.titleEn);
    return reply.code(201).send(res);
  });

  app.get('/admin/content/lessons/:id', { schema: { params: idParam }, ...guardNoValidation }, async (req, reply) => {
    const lesson = await content.getLesson(req.params.id);
    if (!lesson) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such lesson' });
    return lesson;
  });

  /** How each exercise has gone for learners: first answers, the share right first time, and how hard against the course. */
  app.get('/admin/content/lessons/:id/record', { schema: { params: idParam }, ...guardNoValidation }, async (req) => {
    return content.record(req.params.id);
  });

  app.put(
    '/admin/content/lessons/:id',
    { schema: { params: idParam, body: updateBody }, preHandler: guard.preHandler },
    async (req, reply) => {
      const { id } = req.params;
      const b = req.body;
      const res = await content.updateDraft(
        id,
        { titleKu: b.titleKu, titleEn: b.titleEn, exercises: b.exercises as ExerciseInput[] },
        b.lockVersion,
      );
      if (res.ok) return res;
      if (res.code === 'NOT_FOUND') return reply.code(404).send({ code: res.code, message: 'no such lesson' });
      if (res.code === 'INVALID') return reply.code(422).send({ code: res.code, message: 'invalid exercises', issues: res.issues });
      if (res.code === 'CONFLICT')
        return reply.code(409).send({ code: res.code, message: 'lesson changed since you loaded it, reload and retry' });
      return reply.code(409).send({ code: res.code, message: 'only drafts can be edited' });
    },
  );

  // Approving puts a lesson live, so it asks for the publishing permission as well as the editing one.
  for (const [verb, method, permission] of [
    ['submit', content.submit, 'content.edit'],
    ['approve', content.approve, 'content.publish'],
    ['reject', content.reject, 'content.edit'],
  ] as const) {
    const step = { config: { skipValidation: true }, preHandler: [...guard.preHandler, requirePermission(permission)] };
    app.post(`/admin/content/lessons/:id/${verb}`, { schema: { params: idParam }, ...step }, async (req, reply) => {
      const res = await method.call(content, req.params.id);
      if (res.ok) return { ok: true };
      if (res.code === 'NOT_FOUND') return reply.code(404).send({ code: res.code, message: 'no such lesson' });
      if (res.code === 'LISTENING_AUDIO_MISSING') {
        return reply.code(409).send({
          code: res.code,
          message: silentListeningMessage(res.silent),
          missing: [...new Set(res.silent.map((s) => s.text))],
        });
      }
      return reply.code(409).send({ code: res.code, message: `cannot ${verb} in the current state` });
    });
  }

  app.post('/admin/content/lessons/:id/new-version', { schema: { params: idParam }, ...guardNoValidation }, async (req, reply) => {
    const res = await content.editPublished(req.params.id);
    if (res.ok) return reply.code(201).send({ lessonId: res.lessonId });
    if (res.code === 'NOT_FOUND') return reply.code(404).send({ code: res.code, message: 'no such lesson' });
    return reply.code(409).send({ code: res.code, message: 'only published lessons can be re-versioned' });
  });
}
