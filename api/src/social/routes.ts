import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { FOLLOW_LISTS, MENTION_RULES, USERNAME_MAX } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { requireAccount } from '../plugins/auth.js';
import { assertParentalAllowed, requireOpenHere } from '../parental/supervision.js';
import { tellReacted } from './friend-news.js';
import { VISIBILITIES, type SocialService } from './service.js';
import { toPublicProfileDto } from './profile-dto.js';
import { profileCounts } from './profile-counts.js';
import { mentionPeople, showMention } from './mentions.js';
import { AppError } from '../plugins/errors.js';
import {
  PROFILE_CHOICES,
  isProfileSection,
  ProfileActivityService,
} from './profile-activity.js';
import { EngagementService, isEngagementKind, isTargetType, NO_ENGAGEMENT } from './engagement-service.js';
import { CommentLikeService, isCommentKind } from './comment-likes.js';
import { followPage, isFollowCursor, FOLLOW_PAGE_SIZE } from '../friends/follow-lists.js';
import { FriendService, FRIENDS_PAGE_MAX } from '../friends/service.js';
import { FeedService, POST_HALVES, type FeedItem } from '../feed/service.js';
import {
  MAX_REASON_LEN,
  MIN_REASON_LEN,
  REPORT_CATEGORIES,
  UserReportService,
} from './report-service.js';
import type { ReportsService } from '../moderation/reports-service.js';
import type { GardenService } from '../garden/service.js';

/** User search, public profiles and privacy. */
export function registerSocialRoutes(
  server: FastifyInstance,
  social: SocialService,
  deps: { reports?: ReportsService; gardens?: Pick<GardenService, 'glimpse'> } = {},
): void {
  const app = zodRoutes(server);
  const activity = new ProfileActivityService(app.db);
  const feed = new FeedService(app.db);
  const engagement = new EngagementService(app.db, { redis: app.hasDecorator('redis') ? app.redis : undefined, log: app.log });
  const commentLikes = new CommentLikeService(app.db, { redis: app.hasDecorator('redis') ? app.redis : undefined, log: app.log });
  const friends = new FriendService(app.db);
  const reports = new UserReportService(app.db, deps.reports);
  const publicUrl = (key: string): string | null => (app.storage ? app.storage.publicUrl(key) : null);

  /** Username prefix search (rate-limited against scraping). */
  app.get(
    '/users/search',
    {
      schema: { querystring: z.object({ q: z.string().min(1).max(30) }) },
      config: { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireOpenHere('friends')],
    },
    async (req) => ({
      results: await social.search(req.user!.id, req.query.q, (k) => (app.storage ? app.storage.publicUrl(k) : null)),
    }),
  );

  /** Set who can see your profile ('everyone' is refused under 18), who may mention you, and whether your account is private. */
  app.put(
    '/me/privacy',
    {
      schema: {
        body: z
          .object({ visibility: z.enum(VISIBILITIES).optional(), mentions: z.enum(MENTION_RULES).optional(), privateAccount: z.boolean().optional() })
          .refine((b) => b.visibility !== undefined || b.mentions !== undefined || b.privateAccount !== undefined, 'say what to set'),
      },
      preHandler: requireAccount,
    },
    async (req) => {
      const { visibility, mentions, privateAccount } = req.body;
      if (visibility !== undefined) await social.setVisibility(req.user!.id, visibility);
      if (mentions !== undefined) await social.setMentionRule(req.user!.id, mentions);
      if (privateAccount !== undefined) await friends.setPrivate(req.user!.id, privateAccount);
      return { visibility, mentions, privateAccount };
    },
  );

  /** Whom the "@…" being typed could mean: friends first. In a chat (`group`, or `with` the other person), who can be mentioned there. */
  app.get(
    '/mentions/people',
    {
      schema: { querystring: z.object({ q: z.string().max(USERNAME_MAX).optional(), group: lowerUuid().optional(), with: lowerUuid().optional() }) },
      config: { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireOpenHere('friends')],
    },
    async (req) => {
      const { q = '', group, with: other } = req.query;
      return { people: await mentionPeople(app.db, req.user!.id, { query: q, group, other }, publicUrl) };
    },
  );

  /** Takes your own name out of a post, a comment or a bio, whoever wrote it, or puts it back: from then on it is plain text there. */
  app.put(
    '/mentions/:place/:id',
    {
      schema: { params: z.object({ place: z.enum(['bio', 'post', 'image', 'comment', 'image_comment']), id: lowerUuid() }), body: z.object({ shown: z.boolean() }) },
      config: { rateLimit: { max: 60, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => {
      const { place, id } = req.params;
      const { shown } = req.body;
      if (!(await showMention(app.db, req.user!.id, place, id, shown))) throw new AppError('NOT_MENTIONED', 404, 'you are not mentioned there');
      return { shown };
    },
  );

  /**
   * Who this person is friends with. The profile's privacy rules are reused (blocks and visibility), so a profile
   * whose detail you may not see has no friend list either, and the list never names a minor to a non-friend
   * (FriendService.list).
   */
  app.get(
    '/users/:id/friends',
    {
      schema: {
        params: z.object({ id: lowerUuid() }),
        querystring: z.object({
          limit: z.coerce.number().int().min(1).max(FRIENDS_PAGE_MAX).optional(),
          offset: z.coerce.number().int().min(0).max(FRIENDS_PAGE_MAX).optional(),
        }),
      },
    },
    async (req) => {
      const { id } = req.params;
      const { limit, offset } = req.query;
      if ((await social.access(req.user?.id ?? null, id)).private) return { friends: [], total: 0 };
      return friends.list(id, publicUrl, limit, offset, req.user?.id ?? null);
    },
  );

  /**
   * Who follows this person, whom they follow, and the friends among both, a page at a time and the latest first, with
   * where the reader stands with each. As private as the profile itself.
   */
  for (const list of FOLLOW_LISTS) {
    app.get(
      `/users/:id/people/${list}`,
      {
        schema: {
          params: z.object({ id: lowerUuid() }),
          querystring: z.object({
            cursor: z.string().max(80).refine(isFollowCursor).optional(),
            q: z.string().max(60).optional(),
            limit: z.coerce.number().int().min(1).max(FOLLOW_PAGE_SIZE).optional(),
          }),
        },
        config: { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } },
      },
      async (req) => {
        const { id: owner } = req.params;
        const viewer = req.user?.id ?? null;
        if ((await social.access(viewer, owner)).private) return { people: [], total: 0, next: null };
        const { cursor, q, limit } = req.query;
        return followPage(app.db, { list, owner, viewer, cursor, query: q, limit, publicUrl });
      },
    );
  }

  app.get(
    '/users/:id/activity',
    {
      schema: {
        params: z.object({ id: lowerUuid() }),
        querystring: z.object({
          kind: z.string().max(20),
          // Posts only: one half of them, or `first` for the photos, and the notes of somebody without any.
          half: z.enum([...POST_HALVES, 'first']).optional(),
          limit: z.coerce.number().int().min(1).max(50).optional(),
          offset: z.coerce.number().int().min(0).max(10_000).optional(),
        }),
      },
    },
    async (req) => {
      const { id } = req.params;
      const { kind, half, limit = 12, offset = 0 } = req.query;
      if (!isProfileSection(kind)) throw new AppError('BAD_SECTION', 400, 'unknown profile section');

      /*
       * What a person has posted, gated by the profile's privacy and the owner's chosen sections; a hidden section answers
       * an empty list, indistinguishable from an empty one.
       */
      const nothing = { items: [] as FeedItem[] };

      // The profile's own rules for privacy and blocks, shared so they cannot drift.
      const viewerId = req.user?.id ?? null;
      const access = await social.access(viewerId, id);
      if (access.private) return nothing;

      // Hiding a section hides it from others, not from the owner, whose profile marks it hidden.
      if (!access.sections[kind] && viewerId !== id) return nothing;

      // Engagement resolves for whoever is looking, so a stranger's tab never arrives pre-liked.
      const shared = { limit, offset, publicUrl, viewerId };

      // The three engagement tabs are one call; 'saved' is the stored 'bookmark', not worth a migration to rename.
      const ENGAGEMENT_TAB = { likes: 'like', saved: 'bookmark', reposts: 'repost' } as const;
      const engagementKind = ENGAGEMENT_TAB[kind as keyof typeof ENGAGEMENT_TAB];
      if (engagementKind) {
        return { items: await feed.engagedBy(id, engagementKind, shared) };
      }
      if (half !== 'first') return { items: await feed.byAuthor(id, { ...shared, half }) };
      // Answered in one call, so a profile without photos opens on its notes instead of on an empty tab.
      const photos = await feed.byAuthor(id, { ...shared, half: 'photos' });
      const notes = photos.length === 0 ? await feed.byAuthor(id, { ...shared, half: 'notes' }) : [];
      return notes.length > 0 ? { half: 'notes' as const, items: notes } : { half: 'photos' as const, items: photos };
    },
  );

  /**
   * Reports a person to the moderators. It answers the same whether the report is new, a duplicate, or about an
   * account that does not exist, so it reveals neither which ids are real nor past reports; only a too-short reason, the
   * reporter's own input, is refused. Rate limited per hour, since filing reports in bulk is itself a way to attack
   * someone.
   */
  app.post(
    '/users/:id/report',
    {
      schema: {
        params: z.object({ id: lowerUuid() }),
        body: z.object({
          category: z.enum(REPORT_CATEGORIES),
          reason: z.string().min(MIN_REASON_LEN).max(MAX_REASON_LEN),
        }),
      },
      config: { rateLimit: { max: 5, windowMs: 60 * 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => {
      const { id } = req.params;
      const { category, reason } = req.body;
      const res = await reports.report(req.user!.id, id, category, reason);

      if (!res.ok && res.reason === 'reason-too-short') {
        throw new AppError('REASON_TOO_SHORT', 400, `say a little more: at least ${MIN_REASON_LEN} characters`);
      }
      if (!res.ok && res.reason === 'self') {
        throw new AppError('SELF_REPORT', 400, 'you cannot report yourself');
      }
      // 'not-found' and a duplicate both land here on purpose
      return { ok: true };
    },
  );

  /** Choose which sections your own profile shows. */
  app.patch(
    '/me/profile/sections',
    {
      schema: {
        /* Built from the shareable sections, so a new one's toggle is never dropped; an older app's Saved toggle is. */
        body: z.object(
          Object.fromEntries(PROFILE_CHOICES.map((s) => [s, z.boolean().optional()])) as Record<
            (typeof PROFILE_CHOICES)[number],
            z.ZodOptional<z.ZodBoolean>
          >,
        ),
      },
      preHandler: requireAccount,
    },
    async (req) => ({
      sections: await activity.setSections(req.user!.id, req.body),
    }),
  );



  /**
   * Likes, saves or reposts a post. With `{ on }` it sets that state, so a repeated or late request changes nothing;
   * without a body it toggles, the database deciding from what is stored, as older apps expect.
   */
  app.post(
    '/posts/:type/:id/:kind',
    {
      schema: {
        params: z.object({ type: z.string().max(16), id: lowerUuid(), kind: z.string().max(16) }),
        body: z.object({ on: z.boolean().optional() }).nullish(),
      },
      config: { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => {
      const { type, id, kind } = req.params;
      if (!isTargetType(type)) throw new AppError('BAD_TARGET', 400, 'unknown post type');
      if (!isEngagementKind(kind)) throw new AppError('BAD_KIND', 400, 'unknown engagement');

      const wanted = req.body?.on;
      // A like or a repost is a reaction others see, which a parent may have switched off; a bookmark is the reader's
      // own, and taking anything back is always allowed, by a plain toggle too.
      const reacting = kind !== 'bookmark' ? () => assertParentalAllowed(app.db, req.user!.id, 'posts') : undefined;
      if (reacting && wanted === true) await reacting();
      const { on } =
        wanted === undefined ? await engagement.toggle(req.user!.id, type, id, kind, reacting) : await engagement.set(req.user!.id, type, id, kind, wanted);
      if (on && kind === 'like') await tellReacted(type, id, req.user!.id);
      const counts = await engagement.forPosts(req.user!.id, type, [id], publicUrl);
      return { on, engagement: counts.get(id) };
    },
  );

  /**
   * Puts your heart on a comment, under a story or poem (`library`) or a picture (`image`), or takes it off. Set, not
   * toggled, so a repeated or late request changes nothing; answers with the comment's hearts as they now stand.
   */
  app.post(
    '/comments/:kind/:id/like',
    {
      schema: { params: z.object({ kind: z.string().max(16), id: lowerUuid() }), body: z.object({ on: z.boolean() }) },
      config: { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => {
      const { kind, id } = req.params;
      if (!isCommentKind(kind)) throw new AppError('BAD_TARGET', 400, 'unknown comment type');
      const { on } = req.body;
      // A heart is a reaction others see, which a parent may have switched off; taking one back is always allowed.
      if (on) await assertParentalAllowed(app.db, req.user!.id, 'posts');
      return commentLikes.set(req.user!.id, kind, id, on);
    },
  );

  /**
   * How one post has been received (likes, reposts, saves) and whether you are among them, as its page and the wall
   * show. Readable signed out; faces come only of those the reader is told about (post-reactions.ts), never names.
   */
  app.get(
    '/posts/:type/:id/engagement',
    {
      schema: { params: z.object({ type: z.string().max(16), id: lowerUuid() }) },
      config: { rateLimit: { max: 240, windowMs: 60_000, per: 'user-or-ip' as const }, skipValidation: true },
    },
    async (req) => {
      const { type, id } = req.params;
      if (!isTargetType(type)) throw new AppError('BAD_TARGET', 400, 'unknown post type');
      const viewer = req.user?.id ?? null;
      // A post they may not open counts nothing, as one that is not there does.
      const shown = await engagement.readable(viewer, type, id);
      const counts = await engagement.forPosts(viewer, type, shown ? [id] : [], publicUrl);
      return { engagement: counts.get(id) ?? NO_ENGAGEMENT };
    },
  );

  /**
   * A user's public profile, gated by privacy and blocks. Readable signed out, since wall bylines must lead somewhere;
   * a signed-out reader is nobody's friend and sees what any stranger sees.
   */
  app.get(
    '/users/:id',
    { schema: { params: z.object({ id: lowerUuid() }) } },
    async (req) => {
      const id = req.params.id;
      const profile = await social.profile(req.user?.id ?? null, id);
      // Resolve cosmetics to URLs, derive the level, expose only safe favourites and strip every raw key and entitlement
      // field. Clients load media directly; the API never proxies images.
      const dto = toPublicProfileDto(profile, app.storage);
      // The sections this profile shows, so the client renders the right tabs, and the garden and the numbers, which a
      // private profile keeps to itself; a private account that has not let the reader in shows the numbers alone.
      const [sections, garden, found] = profile.private
        ? [null, null, profile.front ? await profileCounts(app.db, id, req.user?.id ?? null) : null]
        : await Promise.all([activity.sections(id), deps.gardens?.glimpse(id) ?? null, profileCounts(app.db, id, req.user?.id ?? null)]);
      const counts = found && sections && !sections.posts && req.user?.id !== id ? { ...found, posts: 0 } : found;
      // your own profile shows you the new photo a person is still checking, through a link only you get
      if (req.user?.id === id && app.hasDecorator('pictures')) {
        const pending = await app.db.query<{ k: string | null }>(`SELECT pending_profile_photo_key AS k FROM users WHERE id = $1`, [id]);
        return { ...dto, sections, garden, counts, profilePhotoPending: await app.pictures.ownerLink(pending.rows[0]?.k) };
      }
      return { ...dto, sections, garden, counts };
    },
  );
}
