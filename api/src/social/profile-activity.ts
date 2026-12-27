import type pg from 'pg';

/** What a profile shows besides the person, and which of it its owner lets others see. */

/**
 * The sections a profile can show, in order. 'posts' is everything they wrote or pictured (stories, poems, gotin,
 * wêne, mîm), and 'saved' is the app's word for bookmarks.
 */
export const PROFILE_SECTIONS = ['posts', 'likes', 'reposts', 'saved'] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

export function isProfileSection(value: string): value is ProfileSection {
  return (PROFILE_SECTIONS as readonly string[]).includes(value);
}

/** What someone keeps to come back to is theirs alone, whatever is stored: the Saved page promises only they see it. */
const OWNER_ONLY_SECTIONS: readonly ProfileSection[] = ['saved'];

/** What an owner may show or hide: the sections others can open, and `games`, the game they are playing now, which friends see. */
export const PROFILE_CHOICES = ['posts', 'games', 'likes', 'reposts'] as const;

/** Everything is visible unless the owner hides it, so a choice added later shows for everyone without a backfill. */
export type SectionVisibility = Record<ProfileSection | (typeof PROFILE_CHOICES)[number], boolean>;

export function resolveSections(stored: unknown): SectionVisibility {
  const bag = (stored ?? {}) as Record<string, unknown>;
  const out = {} as SectionVisibility;
  for (const key of PROFILE_CHOICES) out[key] = bag[key] !== false;
  for (const key of OWNER_ONLY_SECTIONS) out[key] = false;
  return out;
}

export class ProfileActivityService {
  constructor(private readonly pool: pg.Pool) {}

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
}
