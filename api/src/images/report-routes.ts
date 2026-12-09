import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAccount } from '../plugins/auth.js';
import type { ReportsService } from '../moderation/reports-service.js';
import { ImageReportService, type ImageTargetType } from './report-service.js';

const idParam = z.object({ id: lowerUuid() });
const reportBody = z.object({ reason: z.string().max(500).optional() });

/** Image post and comment reports, feeding the shared moderation queue. Rate limited; one report per user per item. */
export function registerImageReportRoutes(server: FastifyInstance, reports?: ReportsService): void {
  const app = zodRoutes(server);
  const mod = new ImageReportService(app.db, reports);
  const targets: ReadonlyArray<[string, ImageTargetType]> = [
    ['/images/:id/report', 'image_post'],
    ['/images/comments/:id/report', 'image_comment'],
  ];
  for (const [url, type] of targets) {
    app.post(
      url,
      { schema: { params: idParam, body: reportBody }, config: { rateLimit: { max: 20, windowMs: 60_000 } }, preHandler: requireAccount },
      async (req, reply) => {
        const res = await mod.report(type, req.params.id, req.user!.id, req.body.reason);
        if (!res.ok) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such item to report' });
        return { reported: true, deduped: res.deduped };
      },
    );
  }
}
