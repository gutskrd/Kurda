import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { CourseMapService } from './service.js';
import { learnerLangOf } from '../content/lesson-i18n.js';

export function registerCourseMapRoutes(server: FastifyInstance): void {
  const app = zodRoutes(server);
  const maps = new CourseMapService(app.db);

  /** Published courses the learner can start. */
  app.get('/courses', { preHandler: requireAuth }, async (req) => {
    return { courses: await maps.listCourses(await learnerLangOf(app.db, req.user!.id)) };
  });

  /** The scrollable skill-tree map for a course, with per-skill state. */
  app.get(
    '/courses/:id/map',
    { schema: { params: z.object({ id: lowerUuid() }) }, preHandler: requireAuth },
    async (req) => {
      const { id } = req.params;
      const map = await maps.forUser(req.user!.id, id);
      if (!map) throw new AppError('COURSE_NOT_FOUND', 404, 'course not found');
      return map;
    },
  );
}
