import type pg from 'pg';
import { GAME_NAMES } from '@kurda/shared';
import { asksToMeetSql } from '../library/meetups.js';
import { EngagementService, type EngagementKind } from './engagement-service.js';
import { multiTitleSql, playedGamesSql } from '../mp/titles.js';

/**
 * What a profile shows besides the person: their posts and recent games. It reads the existing library, image and
 * game tables rather than recording anything new.
 */

/**
 * The sections a profile can show, in order. 'posts' is everything they wrote or pictured (stories, poems, gotin,
 * wêne, mîm), and 'saved' is the app's word for bookmarks.
 */
export const PROFILE_SECTIONS = ['posts', 'games', 'likes', 'reposts', 'saved'] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

export function isProfileSection(value: string): value is ProfileSection {
  return (PROFILE_SECTIONS as readonly string[]).includes(value);
}

/** What someone keeps to come back to is theirs alone, whatever is stored: the Saved page promises only they see it. */
export const OWNER_ONLY_SECTIONS: readonly ProfileSection[] = ['saved'];

/** The sections an owner may show to others or hide. */
export const SHAREABLE_SECTIONS = PROFILE_SECTIONS.filter((s) => !OWNER_ONLY_SECTIONS.includes(s));

/** Sections are visible unless the owner hides them, so a section added later shows for everyone without a backfill. */
export type SectionVisibility = Record<ProfileSection, boolean>;

export function resolveSections(stored: unknown): SectionVisibility {
  const bag = (stored ?? {}) as Record<string, unknown>;
  const out = {} as SectionVisibility;
  for (const key of PROFILE_SECTIONS) out[key] = OWNER_ONLY_SECTIONS.includes(key) ? false : bag[key] !== false;
  return out;
}

/** An entry whose picture is still a media key; the route turns it into a URL. Most sources have no picture. */
export type ActivityEntryWithMedia = ActivityEntry & { mediaId?: string | null };

/** One thing that happened, in a shape every source can be flattened into. */
export interface ActivityEntry {
  id: string;
  kind: ProfileSection;
  /** What it was: a post title, or a game and how it went. */
  title: string;
  /** a second line: an excerpt, a score, a result */
  detail: string | null;
  /** where to go when it is clicked, or null when there is nowhere */
  href: string | null;
  /** a resolved image, for the kinds that have one */
  imageUrl: string | null;
  at: Date;
}

export class ProfileActivityService {
  private readonly engagement: EngagementService;

  constructor(private readonly pool: pg.Pool) {
    this.engagement = new EngagementService(pool);
  }

  async sections(userId: string): Promise<SectionVisibility> {
    const res = await this.pool.query<{ profile_sections: unknown }>(
      `SELECT profile_sections FROM users WHERE id = $1`,
      [userId],
    );
    return resolveSections(res.rows[0]?.profile_sections);
  }

  /** Merge a partial choice over what is stored, so one toggle is one write. */
  async setSections(userId: string, partial: Partial<SectionVisibility>): Promise<SectionVisibility> {
    const res = await this.pool.query<{ profile_sections: unknown }>(
      `UPDATE users SET profile_sections = COALESCE(profile_sections, '{}'::jsonb) || $2::jsonb
        WHERE id = $1 RETURNING profile_sections`,
      [userId, JSON.stringify(partial)],
    );
    return resolveSections(res.rows[0]?.profile_sections);
  }

  /** Everything this person posted, newest first, whatever its kind, in one paged UNION. */
  async allPosts(
    userId: string,
    limit: number,
    offset: number,
  ): Promise<Array<ActivityEntry & { mediaId: string | null }>> {
    const rows = await this.pool.query<{
      id: string;
      source: 'library' | 'image';
      type: string;
      title: string | null;
      body: string | null;
      media_id: string | null;
      created_at: Date;
    }>(
      `SELECT id, 'library' AS source, type, title, body, NULL AS media_id,
              COALESCE(published_at, created_at) AS created_at
         FROM library_posts
        WHERE author_id = $1 AND status = 'published' AND NOT ${asksToMeetSql('library_posts')}
        UNION ALL
       SELECT id, 'image', category, caption, NULL, image_media_id, created_at
         FROM image_posts
        WHERE author_id = $1 AND status = 'published'
        ORDER BY created_at DESC
        LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    );

    return rows.rows.map((r) => ({
      id: r.id,
      kind: 'posts' as const,
      // Gotin and pictures have no title, so the body's start beats a column of "Untitled".
      title: r.title?.trim() || excerpt(r.body ?? '') || 'Untitled',
      detail: r.title?.trim() ? excerpt(r.body ?? '') : null,
      href: r.source === 'image' ? `/app/dimen/${r.id}` : `/app/library/${r.id}`,
      imageUrl: null,
      mediaId: r.media_id,
      at: r.created_at,
    }));
  }


  /**
   * What this person liked or saved, newest first. Engagement rows are (type, id) pointers, so the posts are fetched in
   * two queries and put back in liked order; removed posts drop out.
   */
  async engaged(userId: string, kind: EngagementKind, limit: number, offset: number): Promise<ActivityEntryWithMedia[]> {
    const refs = await this.engagement.listFor(userId, kind, limit, offset);
    if (refs.length === 0) return [];

    const [posts, images] = await Promise.all([
      this.libraryByIds(refs.filter((r) => r.targetType === 'library').map((r) => r.targetId)),
      this.imagesByIds(refs.filter((r) => r.targetType === 'image').map((r) => r.targetId)),
    ]);

    const out: ActivityEntryWithMedia[] = [];
    for (const ref of refs) {
      const found = ref.targetType === 'library' ? posts.get(ref.targetId) : images.get(ref.targetId);
      // The entry keeps its own kind, so a liked picture renders as a picture.
      if (found) out.push({ ...found, at: ref.at });
    }
    return out;
  }

  /** Published stories and poems by id, keyed for the caller to order. */
  private async libraryByIds(ids: string[]): Promise<Map<string, ActivityEntryWithMedia>> {
    const map = new Map<string, ActivityEntryWithMedia>();
    if (ids.length === 0) return map;
    const rows = await this.pool.query<{ id: string; type: string; title: string | null; body: string }>(
      `SELECT id, type, title, body FROM library_posts WHERE id = ANY($1) AND status = 'published' AND NOT ${asksToMeetSql('library_posts')}`,
      [ids],
    );
    for (const r of rows.rows) {
      map.set(r.id, {
        id: r.id,
        // inside likes/saved these are all just posts you engaged with
        kind: 'posts',
        // a gotin has no title, so the words stand in for one
        title: r.title?.trim() || excerpt(r.body) || 'Untitled',
        detail: r.title?.trim() ? excerpt(r.body) : null,
        href: `/app/library/${r.id}`,
        imageUrl: null,
        at: new Date(),
      });
    }
    return map;
  }

  /** Published pictures by id. The caller resolves the media key to a URL. */
  private async imagesByIds(ids: string[]): Promise<Map<string, ActivityEntryWithMedia>> {
    const map = new Map<string, ActivityEntryWithMedia>();
    if (ids.length === 0) return map;
    const rows = await this.pool.query<{ id: string; caption: string | null; image_media_id: string | null }>(
      `SELECT id, caption, image_media_id FROM image_posts WHERE id = ANY($1) AND status = 'published'`,
      [ids],
    );
    for (const r of rows.rows) {
      map.set(r.id, {
        id: r.id,
        kind: 'posts',
        title: r.caption?.trim() || 'Untitled',
        detail: null,
        href: `/app/dimen/${r.id}`,
        imageUrl: null,
        mediaId: r.image_media_id,
        at: new Date(),
      });
    }
    return map;
  }

  /** Recent finished games across every mode, newest first, in one UNION; games in progress are not results. */
  async games(userId: string, limit: number, offset: number): Promise<ActivityEntry[]> {
    const rows = await this.pool.query<{
      id: string; game: string; outcome: string | null; detail: string | null; at: Date;
    }>(
      `SELECT id, game, outcome, detail, at FROM (
         SELECT w.id::text AS id, '${GAME_NAMES.peyvok}' AS game, w.status AS outcome,
                w.difficulty AS detail, w.finished_at AS at
           FROM wordle_games w
          WHERE w.user_id = $1 AND w.finished_at IS NOT NULL AND w.status <> 'playing'
         UNION ALL
         SELECT r.id::text, '${GAME_NAMES.rhyme}', NULL,
                r.score::text || ' points', r.ended_at
           FROM rhyme_games r
          WHERE r.user_id = $1 AND r.ended_at IS NOT NULL
         UNION ALL
         SELECT g.id::text, '${GAME_NAMES.race}', NULL,
                g.wpm::text || ' WPM', g.finished_at
           FROM race_games g
          WHERE g.user_id = $1 AND g.finished_at IS NOT NULL
         UNION ALL
         SELECT b.battle_id::text, '${GAME_NAMES['wordle-battle']}',
                CASE WHEN b.solved THEN 'won' ELSE 'lost' END,
                b.guess_count::text || ' guesses', b.finished_at
           FROM wordle_battle_players b
          WHERE b.user_id = $1 AND b.finished_at IS NOT NULL
         UNION ALL
         SELECT p.lobby_id::text, ${multiTitleSql('l.game')},
                CASE WHEN p.place = 1 THEN 'won' ELSE NULL END,
                CASE WHEN l.mode = 'solo' THEN 'against Hevalo' ELSE 'place ' || p.place::text END, l.finished_at
           FROM game_lobby_players p JOIN game_lobbies l ON l.id = p.lobby_id
          WHERE p.user_id = $1 AND NOT p.removed AND l.status = 'finished' AND p.place IS NOT NULL
            -- a game that is no longer part of Hevalo has no name to show here
            AND ${playedGamesSql('l.game')}
       ) AS played
       ORDER BY at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    );
    return rows.rows.map((r) => ({
      id: `${r.game}:${r.id}`,
      kind: 'games' as const,
      title: r.game,
      detail: [r.outcome ? outcomeLabel(r.outcome) : null, r.detail].filter(Boolean).join(' · ') || null,
      href: null,
      imageUrl: null,
      at: r.at,
    }));
  }
}

/** "won"/"lost" read better capitalised beside a game's name. */
function outcomeLabel(status: string): string {
  return status === 'won' ? 'Won' : status === 'lost' ? 'Lost' : status;
}

function excerpt(body: string, n = 120): string {
  const clean = body.replace(/\s+/g, ' ').trim();
  return clean.length > n ? `${clean.slice(0, n).trimEnd()}…` : clean;
}
