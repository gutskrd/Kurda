/**
 * A Roj as its reader gets it, from the same columns and rules on every page that shows one: the tray, the kept days and
 * the memories. Friends only ever get pictures that are clear; an owner sees their own that a person is still checking,
 * through a short-lived private link.
 */
import {
  ROJ_HOURS,
  ROJ_NOW,
  ROJ_REACTED_SHOWN,
  type RojCard,
  type RojGround,
  type RojItem,
  type RojKind,
  type RojLayers,
  type RojMark,
  type RojPerson,
  type RojReacted,
  type RojWho,
} from '@kurda/shared';
import { resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { pictureStateSql } from '../media/postMedia.js';
import { areFriendsSql } from '../users/age.js';
import { faceStateSql, mayReactSql, namedToSql, reactedJoinSql, rojOwnerMinorSql } from './access.js';
import { pictureKeys } from './pictures.js';

export type PictureState = 'clear' | 'removed' | 'held';

export interface ItemRow {
  id: string;
  author_id: string;
  kind: RojKind;
  picture_key: string | null;
  face_key: string | null;
  video_key: string | null;
  ground: RojGround | null;
  card: RojCard | null;
  layers: RojLayers;
  status: 'published' | 'held' | 'removed';
  audience: RojWho['audience'];
  answers: RojWho['answers'];
  created_at: Date;
  expires_at: Date;
  picture_state: PictureState | null;
  face_state: PictureState | null;
  /** null without a video; `making` until its pictures were taken out and checked */
  video_state: PictureState | 'making' | null;
  video_ms: number | null;
  seen: boolean;
  reaction: RojMark | null;
  /** the reader's own face behind their reaction */
  reaction_face_key: string | null;
  reaction_face_state: PictureState | null;
  /** both true on the reader's own */
  may_react: boolean;
  may_write: boolean;
  /** both null on somebody else's */
  seen_by: number | null;
  reacted: { count: number; latest: ReactedRow[] } | null;
}

/** A friend's reaction as `reactedJoinSql` reads it. */
export interface ReactedRow {
  reaction: RojMark;
  face_id: string | null;
  face_key: string | null;
}

export const toReacted = (r: ReactedRow, publicUrl: PublicUrl): RojReacted => {
  const face = r.face_key === null ? null : publicUrl(r.face_key);
  return { reaction: r.reaction, face, faceId: r.face_id };
};

/** The columns of an `ItemRow` for Roj `r` and the reader `viewer` (a uuid expression), beside `itemJoinsSql`. */
export const itemColumnsSql = (viewer: string): string => `r.id, r.author_id, r.kind, r.picture_key, r.face_key, r.video_key, r.ground, r.card, r.layers, r.status, r.audience, r.answers, r.created_at, r.expires_at,
       (r.author_id = ${viewer} OR ${mayReactSql('r', viewer)}) AS may_react,
       (r.author_id = ${viewer} OR (r.answers <> 'nobody' AND ${areFriendsSql('r.author_id', viewer)})) AS may_write,
       CASE WHEN r.picture_key IS NOT NULL THEN ${pictureStateSql('rp')} END AS picture_state,
       CASE WHEN r.face_key IS NOT NULL THEN ${pictureStateSql('rf')} END AS face_state,
       CASE WHEN r.video_key IS NOT NULL THEN CASE WHEN rv.scan_status = 'pending' THEN 'making' ELSE ${pictureStateSql('rv')} END END AS video_state, rv.sound_ms AS video_ms,
       rs.roj_id IS NOT NULL AS seen, rs.reaction, rrf.picture_key AS reaction_face_key, ${faceStateSql('rrf', 'rrm')} AS reaction_face_state,
       CASE WHEN r.author_id = ${viewer} AND NOT ${rojOwnerMinorSql('r.author_id')}
            THEN (SELECT count(*)::int FROM roj_seen sb JOIN users su ON su.id = sb.viewer_id WHERE sb.roj_id = r.id AND ${namedToSql('su', viewer)}) END AS seen_by,
       CASE WHEN r.author_id = ${viewer}
            THEN (SELECT json_build_object('count', count(*),
                           'latest', COALESCE(json_agg(json_build_object('reaction', t.reaction, 'face_id', t.face_id, 'face_key', t.face_key) ORDER BY t.n)
                                                FILTER (WHERE t.n <= ${ROJ_REACTED_SHOWN}), '[]'::json))
                    FROM (SELECT shown.*, row_number() OVER (ORDER BY sb.reacted_at DESC NULLS LAST, sb.viewer_id) AS n
                            FROM roj_seen sb JOIN users su ON su.id = sb.viewer_id ${reactedJoinSql('sb', 'shown')}
                           WHERE sb.roj_id = r.id AND shown.reaction IS NOT NULL AND ${namedToSql('su', viewer)}) t) END AS reacted`;

export const itemJoinsSql = (viewer: string): string => `LEFT JOIN media_uploads rp ON rp.key = r.picture_key
       LEFT JOIN media_uploads rf ON rf.key = r.face_key
       LEFT JOIN media_uploads rv ON rv.key = r.video_key
       LEFT JOIN roj_seen rs ON rs.roj_id = r.id AND rs.viewer_id = ${viewer}
       LEFT JOIN roj_faces rrf ON rrf.id = rs.face_id LEFT JOIN media_uploads rrm ON rrm.key = rrf.picture_key`;

/** What answers a page's pictures: public addresses, and private links for an owner's own. */
export interface PictureLinks {
  publicUrl: PublicUrl;
  ownerLinks(keys: readonly string[]): Promise<Map<string, string>>;
}

/** A face as the person on it gets it: a private link, found in `privately`, while it is held. */
export const ownFaceUrl = (key: string | null, state: PictureState | null, publicUrl: PublicUrl, privately: ReadonlyMap<string, string>): string | null => {
  if (key === null) return null;
  return state === 'clear' ? publicUrl(key) : state === 'held' ? (privately.get(key) ?? null) : null;
};

const waits = (r: ItemRow): boolean =>
  r.status === 'held' || r.picture_state === 'held' || r.face_state === 'held' || r.video_state === 'held' || r.video_state === 'making';

/** A video's day begins when it goes up, not when it was sent. */
const sharedAt = (r: ItemRow): Date => (r.kind === 'video' && r.status === 'published' ? new Date(r.expires_at.getTime() - ROJ_HOURS * 3_600_000) : r.created_at);

/** The rows as `viewer` gets them, in the order given; the private links of a page come from one read. */
export async function toItems(rows: readonly ItemRow[], viewer: string, links: PictureLinks): Promise<RojItem[]> {
  const waiting = rows.flatMap((r) => {
    if (r.author_id === viewer) return waits(r) ? pictureKeys(r) : [];
    return r.reaction_face_state === 'held' ? [r.reaction_face_key!] : [];
  });
  const privately = waiting.length > 0 ? await links.ownerLinks(waiting) : new Map<string, string>();
  const picture = (r: ItemRow, key: string | null, state: PictureState | 'making' | null): string | null => {
    if (key === null) return null;
    if (state === 'clear') return links.publicUrl(key);
    return r.author_id === viewer && (state === 'held' || state === 'making') ? (privately.get(key) ?? null) : null;
  };
  const reaction = (r: ItemRow): Pick<RojItem, 'reaction' | 'reactionFace'> => {
    const face = ownFaceUrl(r.reaction_face_key, r.reaction_face_state, links.publicUrl, privately);
    // a face taken on the spot is nothing without its picture
    const gone = r.reaction === ROJ_NOW && (r.reaction_face_state ?? 'removed') === 'removed';
    return { reaction: gone ? null : r.reaction, reactionFace: face };
  };
  return rows.map((r) => {
    const own = r.author_id === viewer;
    return {
      id: r.id,
      kind: r.kind,
      picture: picture(r, r.picture_key, r.picture_state),
      face: picture(r, r.face_key, r.face_state),
      ...(r.video_key === null ? {} : { video: { url: picture(r, r.video_key, r.video_state), ms: r.video_ms ?? 0 } }),
      ground: r.ground,
      card: r.card,
      layers: r.layers,
      createdAt: sharedAt(r).toISOString(),
      expiresAt: r.expires_at.toISOString(),
      seen: own || r.seen,
      ...(own
        ? {
            reaction: null,
            who: { audience: r.audience, answers: r.answers },
            ...(waits(r) ? { checking: true } : {}),
            ...(r.video_state === 'making' ? { making: true as const } : {}),
            ...(r.seen_by === null ? {} : { seenBy: r.seen_by }),
            reacted: { count: r.reacted?.count ?? 0, latest: (r.reacted?.latest ?? []).map((l) => toReacted(l, links.publicUrl)) },
          }
        : { ...reaction(r), ...(r.audience === 'friends' ? { friendsOnly: true as const } : {}), ...(r.may_react ? {} : { mayReact: false as const }), ...(r.may_write ? {} : { mayWrite: false as const }) }),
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
