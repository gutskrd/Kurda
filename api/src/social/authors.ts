import type pg from 'pg';
import type { RojSign } from '@kurda/shared';
import { premiumUntilSql, resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { askOften } from '../db/often.js';
import { unavailableSql } from '../moderation/availability.js';
import { daySignSql } from '../roj/access.js';

/** Who wrote something: one loader for every posting surface, so each person has one face across the app. */
export interface Author {
  id: string;
  username: string;
  /** The name they chose to be shown by, public as on their profile; null when they have none. */
  displayName: string | null;
  /** already resolved (uploaded photo -> chosen avatar) */
  avatarUrl: string | null;
  /**
   * Present (true) while the account is suspended or banned and what it shared was kept: the byline says the account
   * isn't available (moderation/availability.ts).
   */
  unavailable?: true;
  /** Present (true) while they are a Hevalo+ member, whose seal stands after their name as on their profile. */
  member?: true;
  /** Present while they have a day the reader may open, on the pages that read it (`loadAuthors` with a `viewerId`). */
  day?: RojSign;
}

/** Looks up a batch of authors in one query; callers pass every id on the page, duplicates included. */
export async function loadAuthors(
  pool: pg.Pool,
  ids: readonly string[],
  publicUrl: PublicUrl = () => null,
  viewerId: string | null = null,
): Promise<Map<string, Author>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await askOften<{
    id: string;
    username: string;
    display_name: string | null;
    profile_photo_key: string | null;
    selected_avatar_key: string | null;
    unavailable: boolean;
    member: boolean | null;
    day: RojSign | null;
  }>(
    pool,
    `SELECT id, username, display_name, profile_photo_key, selected_avatar_key, ${unavailableSql('users')} AS unavailable,
            ${premiumUntilSql('users')} > now() AS member,
            ${viewerId === null ? 'NULL' : daySignSql('users.id', '$2::uuid')} AS day
       FROM users WHERE id = ANY($1)`,
    viewerId === null ? [unique] : [unique, viewerId],
  );
  return new Map(
    rows.rows.map((r) => [
      r.id,
      {
        id: r.id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
        ...(r.unavailable ? { unavailable: true as const } : r.member ? { member: true as const } : {}),
        ...(r.day ? { day: r.day } : {}),
      },
    ]),
  );
}

/** A stand-in for an author whose account was deleted; the post survives, so it still needs a name. */
export function unknownAuthor(id: string): Author {
  return { id, username: 'Deleted account', displayName: null, avatarUrl: null };
}
