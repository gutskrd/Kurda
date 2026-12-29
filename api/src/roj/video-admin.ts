/**
 * The console's page of videos (@kurda/shared roj-video.ts): who shared one, how many saw it, saw its end, reacted and passed
 * it on, in the order asked for, and who may share one at all. The numbers are counted when the page is read, over the
 * thirty days a day is kept, so nothing is stored for them. A day shared with friends alone is among them: the team answers for
 * its sound too.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  NEW_REACTOR_DAYS, ROJ_HOURS, ROJ_KEEP_DAYS, ROJ_VIDEO_POSTERS, VIDEOS_PAGE, VIDEO_SORTS, VIDEO_VIEWS, rojWords,
  type AdminVideos, type RojLayers, type RojMark, type VideoSort, type VideoStanding, type VideoView,
} from '@kurda/shared';
import { requirePermission } from '../admin/permissions.js';
import { lowerUuid } from '../http/ids.js';
import type { PictureReviewService } from '../moderation/pictures-service.js';
import { AppError } from '../plugins/errors.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import type { RojVideos } from './videos.js';

/** What the long swipe sends (shared/src/roj-faces.ts). */
const LIKE: RojMark = '😍';

const STANDING = `CASE WHEN r.status = 'removed' THEN 'removed' WHEN r.status = 'held' AND vm.scan_status = 'pending' THEN 'making'
                       WHEN r.status = 'held' THEN 'waiting' WHEN r.expires_at > now() THEN 'live' ELSE 'over' END`;
const VIEW: Readonly<Record<VideoView, string>> = {
  all: 'true',
  live: `v.standing = 'live'`,
  unwatched: `v.standing IN ('live', 'over') AND v.team_saw_at IS NULL`,
  waiting: `v.standing IN ('waiting', 'making')`,
  removed: `v.standing = 'removed'`,
};
const ORDER: Readonly<Record<VideoSort, string>> = {
  newest: 'v.at DESC',
  reactions: 'n.reactions DESC, n.seen DESC, v.at DESC',
  likes: 'n.likes DESC, n.reactions DESC, v.at DESC',
  shares: 'sh.shares DESC, n.reactions DESC, v.at DESC',
  ended: 'n.ended DESC, n.seen DESC, v.at DESC',
  seen: 'n.seen DESC, v.at DESC',
};

const day = z.iso.date();
const listQuery = z.object({
  from: day.optional(),
  to: day.optional(),
  view: z.enum(VIDEO_VIEWS).default('all'),
  sort: z.enum(VIDEO_SORTS).default('newest'),
  page: z.coerce.number().int().min(0).max(1000).default(0),
});

interface Row {
  id: string; author_id: string; username: string; display_name: string | null; standing: VideoStanding; at: Date; ms: number | null; audience: 'friends' | 'everyone';
  layers: RojLayers; picture_key: string | null; video_key: string; seen: number; ended: number; reactions: number; each: Partial<Record<RojMark, number>> | null;
  likes: number; shares: number; from_new: number; reports: number; team_saw_at: Date | null; team_saw_by: string | null; reacted_to: number; total: number;
}

export function registerVideoAdminRoutes(server: FastifyInstance, videos: RojVideos, deps: { pictures: PictureReviewService }): void {
  const app = zodRoutes(server);
  const preHandler = requirePermission('videos.manage');
  const publicUrl = (key: string | null): string | null => (key && app.hasDecorator('storage') ? (app.storage?.publicUrl(key) ?? null) : null);

  app.get('/admin/videos', { schema: { querystring: listQuery }, preHandler }, async (req): Promise<AdminVideos> => {
    const { from, to, view, sort, page } = req.query;
    const res = await app.db.query<Row>(
      `WITH v AS MATERIALIZED (
         SELECT r.id, r.author_id, r.audience, r.layers, r.picture_key, r.video_key, r.team_saw_at, r.team_saw_by, vm.sound_ms AS ms, ${STANDING} AS standing,
                CASE WHEN r.status = 'published' THEN r.expires_at - make_interval(hours => $1::int) ELSE r.created_at END AS at
           FROM roj_items r JOIN media_uploads vm ON vm.key = r.video_key
          WHERE r.kind = 'video' AND r.created_at >= now() - make_interval(days => $2::int)
            AND ($3::date IS NULL OR r.created_at >= $3::date) AND ($4::date IS NULL OR r.created_at < $4::date + 1)
       )
       SELECT v.*, u.username, u.display_name, tu.username AS team_saw_by, n.*, sh.shares, rp.reports,
              (SELECT count(DISTINCT o.author_id)::int FROM roj_seen os JOIN roj_items o ON o.id = os.roj_id
                WHERE os.viewer_id = v.author_id AND os.reaction IS NOT NULL AND o.kind = 'video' AND o.author_id <> v.author_id
                  AND ($3::date IS NULL OR o.created_at >= $3::date) AND ($4::date IS NULL OR o.created_at < $4::date + 1)) AS reacted_to,
              count(*) OVER ()::int AS total
         FROM v JOIN users u ON u.id = v.author_id LEFT JOIN users tu ON tu.id = v.team_saw_by
         CROSS JOIN LATERAL (
           SELECT COALESCE(sum(g.n), 0)::int AS seen, COALESCE(sum(g.ended), 0)::int AS ended, COALESCE(sum(g.young), 0)::int AS from_new,
                  COALESCE(sum(g.n) FILTER (WHERE g.reaction IS NOT NULL), 0)::int AS reactions, COALESCE(sum(g.n) FILTER (WHERE g.reaction = $5), 0)::int AS likes,
                  json_object_agg(g.reaction, g.n) FILTER (WHERE g.reaction IS NOT NULL) AS each
             FROM (SELECT s.reaction, count(*)::int AS n, count(*) FILTER (WHERE s.ended)::int AS ended,
                          count(*) FILTER (WHERE s.reaction IS NOT NULL AND su.created_at > s.reacted_at - make_interval(days => $6::int))::int AS young
                     FROM roj_seen s JOIN users su ON su.id = s.viewer_id WHERE s.roj_id = v.id GROUP BY s.reaction) g
         ) n
         CROSS JOIN LATERAL (SELECT count(*)::int AS shares FROM roj_shares x WHERE x.roj_id = v.id) sh
         CROSS JOIN LATERAL (SELECT count(*)::int AS reports FROM reports p WHERE p.target_type = 'roj' AND p.target_id = v.id::text) rp
        WHERE ${VIEW[view]}
        ORDER BY ${ORDER[sort]}, v.id LIMIT $7 OFFSET $8`,
      [ROJ_HOURS, ROJ_KEEP_DAYS, from ?? null, to ?? null, LIKE, NEW_REACTOR_DAYS, VIDEOS_PAGE, page * VIDEOS_PAGE],
    );
    return {
      videos: res.rows.map((r) => {
        const open = r.standing === 'live' || r.standing === 'over';
        return {
          id: r.id,
          by: { id: r.author_id, username: r.username, displayName: r.display_name },
          standing: r.standing,
          at: r.at.toISOString(),
          ms: r.ms ?? 0,
          audience: r.audience,
          words: rojWords(r.layers) || null,
          picture: open ? publicUrl(r.picture_key) : null,
          video: open ? publicUrl(r.video_key) : null,
          seen: r.seen,
          ended: r.ended,
          reactions: r.reactions,
          each: (Object.entries(r.each ?? {}) as [RojMark, number][]).map(([reaction, count]) => ({ reaction, count })).sort((a, b) => b.count - a.count),
          likes: r.likes,
          shares: r.shares,
          fromNew: r.from_new,
          reports: r.reports,
          teamSaw: r.team_saw_at ? { at: r.team_saw_at.toISOString(), by: r.team_saw_by } : null,
          reactedTo: r.reacted_to,
        };
      }),
      total: res.rows[0]?.total ?? 0,
      posters: await videos.posters(),
    };
  });

  /** Somebody of the team watched one, or will look again. */
  app.put(
    '/admin/videos/:id/watched',
    { schema: { params: z.object({ id: lowerUuid() }), body: z.object({ watched: z.boolean() }) }, preHandler },
    async (req, reply) => {
      const r = await app.db.query(
        `UPDATE roj_items SET team_saw_at = CASE WHEN $2::boolean THEN now() END, team_saw_by = CASE WHEN $2::boolean THEN $3::uuid END WHERE id = $1 AND kind = 'video'`,
        [req.params.id, req.body.watched, req.user!.id],
      );
      if (!r.rowCount) throw new AppError('NOT_FOUND', 404, 'no such video');
      return reply.code(204).send();
    },
  );

  /** Hides one from everybody until it is decided on the Picture checks page, whose case is the answer. */
  app.post('/admin/videos/:id/hide', { schema: { params: z.object({ id: lowerUuid() }) }, config: { skipValidation: true }, preHandler }, async (req) => {
    const caseId = await deps.pictures.staffHold(req.params.id);
    if (!caseId) throw new AppError('NOT_FOUND', 404, 'no such video is up');
    return { caseId };
  });

  app.put('/admin/videos/posters', { schema: { body: z.object({ posters: z.enum(ROJ_VIDEO_POSTERS) }) }, preHandler }, async (req) => {
    await videos.setPosters(app.db, req.user!.id, req.body.posters);
    return { posters: await videos.posters() };
  });
}
