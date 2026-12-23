/**
 * A Roj as its reader gets it, from the same columns and rules on every page that shows one: the tray, the kept days and
 * the memories. Friends only ever get pictures that are clear; an owner sees their own that a person is still checking,
 * through a short-lived private link.
 */
import type { RojGround, RojItem, RojKind, RojLayers, RojPerson, RojReaction } from '@kurda/shared';
import { resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { pictureStateSql } from '../media/postMedia.js';
import { namedToSql } from './access.js';
import { pictureKeys } from './pictures.js';

type PictureState = 'clear' | 'removed' | 'held';

export interface ItemRow {
  id: string;
  author_id: string;
  kind: RojKind;
  picture_key: string | null;
  face_key: string | null;
  ground: RojGround | null;
  layers: RojLayers;
  status: 'published' | 'held' | 'removed';
  created_at: Date;
  expires_at: Date;
  picture_state: PictureState | null;
  face_state: PictureState | null;
  seen: boolean;
  reaction: RojReaction | null;
  /** null on somebody else's */
  seen_by: number | null;
}

/** The columns of an `ItemRow` for Roj `r` and the reader `viewer` (a uuid expression), beside `itemJoinsSql`. */
export const itemColumnsSql = (viewer: string): string => `r.id, r.author_id, r.kind, r.picture_key, r.face_key, r.ground, r.layers, r.status, r.created_at, r.expires_at,
       CASE WHEN r.picture_key IS NOT NULL THEN ${pictureStateSql('rp')} END AS picture_state,
       CASE WHEN r.face_key IS NOT NULL THEN ${pictureStateSql('rf')} END AS face_state,
       rs.roj_id IS NOT NULL AS seen, rs.reaction,
       CASE WHEN r.author_id = ${viewer}
            THEN (SELECT count(*)::int FROM roj_seen sb JOIN users su ON su.id = sb.viewer_id WHERE sb.roj_id = r.id AND ${namedToSql('su', viewer)}) END AS seen_by`;

export const itemJoinsSql = (viewer: string): string => `LEFT JOIN media_uploads rp ON rp.key = r.picture_key
       LEFT JOIN media_uploads rf ON rf.key = r.face_key
       LEFT JOIN roj_seen rs ON rs.roj_id = r.id AND rs.viewer_id = ${viewer}`;

/** What answers a page's pictures: public addresses, and private links for an owner's own. */
export interface PictureLinks {
  publicUrl: PublicUrl;
  ownerLinks(keys: readonly string[]): Promise<Map<string, string>>;
}

const waits = (r: ItemRow): boolean => r.status === 'held' || r.picture_state === 'held' || r.face_state === 'held';

/** The rows as `viewer` gets them, in the order given; the private links of a page come from one read. */
export async function toItems(rows: readonly ItemRow[], viewer: string, links: PictureLinks): Promise<RojItem[]> {
  const waiting = rows.filter((r) => r.author_id === viewer && waits(r)).flatMap(pictureKeys);
  const privately = waiting.length > 0 ? await links.ownerLinks(waiting) : new Map<string, string>();
  const picture = (r: ItemRow, key: string | null, state: PictureState | null): string | null => {
    if (key === null) return null;
    if (state === 'clear') return links.publicUrl(key);
    return r.author_id === viewer && state === 'held' ? (privately.get(key) ?? null) : null;
  };
  return rows.map((r) => {
    const own = r.author_id === viewer;
    return {
      id: r.id,
      kind: r.kind,
      picture: picture(r, r.picture_key, r.picture_state),
      face: picture(r, r.face_key, r.face_state),
      ground: r.ground,
      layers: r.layers,
      createdAt: r.created_at.toISOString(),
      expiresAt: r.expires_at.toISOString(),
      seen: own || r.seen,
      reaction: own ? null : r.reaction,
      ...(own ? { ...(waits(r) ? { checking: true } : {}), seenBy: r.seen_by ?? 0 } : {}),
    };
  });
}

export interface PersonRow {
  username: string;
  display_name: string | null;
  profile_photo_key: string | null;
  selected_avatar_key: string | null;
}

export const toPerson = (id: string, r: PersonRow, publicUrl: PublicUrl): RojPerson => ({
  id,
  username: r.username,
  displayName: r.display_name,
  avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
});
