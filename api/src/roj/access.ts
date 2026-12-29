/**
 * Who may see a Roj, as SQL. Every read, write and report about somebody else's Roj asks these, so nothing shows one to a
 * person it was not shared with: it goes to the author's friends for a day, or to everyone with an account where the author
 * said so, and after that only to friends, while it is in one of the author's memories. The faces people react with go the
 * other way, to the day's owner alone. All arguments are aliases or uuid expressions from this codebase, never input.
 */
import type { RojLayersProblem } from '@kurda/shared';
import { notBlockedSql } from '../friends/blocked.js';
import { pictureStateSql } from '../media/postMedia.js';
import { availableSql } from '../moderation/availability.js';
import { AppError } from '../plugins/errors.js';
import { areFriendsSql, minorSql, notKnownAdultSql, writtenForSql } from '../users/age.js';
import { unseenByOthersSql } from '../users/kind.js';

/** SQL: the days of Roj `r` friends still see are not over. */
export const liveSql = (r: string): string => `${r}.expires_at > now()`;

/** SQL: Roj `r` is kept in a memory, which its author's friends can open after its day. */
export const inMemorySql = (r: string): string => `EXISTS (SELECT 1 FROM roj_memory_items rmi WHERE rmi.roj_id = ${r}.id)`;

/**
 * SQL: nothing about Roj `r` waits for a person or was taken down. Its pictures are asked too, not only its status, so a
 * picture that is held shows to nobody whatever the row says.
 */
export function shownSql(r: string): string {
  return `(${r}.status = 'published'
       AND NOT EXISTS (SELECT 1 FROM media_uploads rm WHERE rm.key IN (${r}.picture_key, ${r}.face_key, ${r}.video_key) AND ${pictureStateSql('rm')} <> 'clear'))`;
}

/**
 * SQL: what `author` shares reaches `viewer`: accepted friends, or people `others` lets in beside them, with no block either
 * way, the author's account open, not suspended and not held, and both on the right side of their country's rules, as for
 * posts (`writtenForSql`).
 */
export function sharesWithSql(author: string, viewer: string, others = 'false'): string {
  return `(EXISTS (SELECT 1 FROM users ra WHERE ra.id = ${author} AND ra.deleted_at IS NULL AND ra.held_at IS NULL AND ${availableSql('ra')})
       AND (${areFriendsSql(author, viewer)} OR ${others}) AND ${notBlockedSql(author, viewer)} AND ${writtenForSql(author, viewer)})`;
}

/**
 * SQL: Roj `r` is for everyone, and `viewer` is one of them: an account of a person's own, never a guest, a child's profile
 * or somebody signed out. The author's age is asked again here, so a birth month put right later closes it.
 */
const forEveryoneSql = (r: string, viewer: string): string => `(${r}.audience = 'everyone' AND ${liveSql(r)}
       AND EXISTS (SELECT 1 FROM users ea WHERE ea.id = ${r}.author_id AND NOT ${notKnownAdultSql('ea')})
       AND EXISTS (SELECT 1 FROM users ev WHERE ev.id = ${viewer} AND ev.deleted_at IS NULL AND NOT ${unseenByOthersSql('ev')}))`;

/** SQL: `viewer`, who is not its author, may open Roj `r` now. */
export function openToSql(r: string, viewer: string): string {
  return `(${shownSql(r)} AND (${liveSql(r)} OR ${inMemorySql(r)}) AND ${sharesWithSql(`${r}.author_id`, viewer, forEveryoneSql(r, viewer))})`;
}

/**
 * SQL: `viewer`, who may open Roj `r`, may react to it. Between people who are no friends both are adults: the owner to have
 * shared it with everyone, and the one reacting because a reaction can be a picture of their face.
 */
export function mayReactSql(r: string, viewer: string): string {
  return `(${r}.answers <> 'nobody' AND (${areFriendsSql(`${r}.author_id`, viewer)}
       OR (${r}.answers = 'everyone' AND EXISTS (SELECT 1 FROM users er WHERE er.id = ${viewer} AND NOT ${notKnownAdultSql('er')}))))`;
}

/**
 * SQL: a `RojSign` as JSON, or null: `author` has a day that `viewer` may open, for a face on the wall or on a profile. Read
 * with the author's own row, off the index on (author_id, expires_at).
 */
export function daySignSql(author: string, viewer: string): string {
  return `(SELECT json_build_object('until', max(dr.expires_at), 'fresh', bool_or(ds.roj_id IS NULL))
             FROM roj_items dr LEFT JOIN roj_seen ds ON ds.roj_id = dr.id AND ds.viewer_id = ${viewer}
            WHERE dr.author_id = ${author} AND dr.author_id <> ${viewer} AND ${liveSql('dr')} AND ${openToSql('dr', viewer)}
           HAVING count(*) > 0)`;
}

/**
 * SQL: the person behind `alias` is named to `owner` among those who opened a Roj: not once closed, suspended or blocked, and
 * of people who are no friends only known adults, so a day shared with everyone collects no names of minors.
 */
export function namedToSql(alias: string, owner: string): string {
  return `(${alias}.deleted_at IS NULL AND ${availableSql(alias)} AND ${notBlockedSql(`${alias}.id`, owner)}
       AND (NOT ${notKnownAdultSql(alias)} OR ${areFriendsSql(`${alias}.id`, owner)}))`;
}

/** SQL: moderation took Roj `r` or one of its pictures down, so its own author no longer sees it either. */
export function takenDownSql(r: string): string {
  return `(${r}.status = 'removed'
       OR EXISTS (SELECT 1 FROM media_uploads rt WHERE rt.key IN (${r}.picture_key, ${r}.face_key, ${r}.video_key) AND ${pictureStateSql('rt')} = 'removed'))`;
}

/**
 * SQL: where face `f` stands, from its upload `m` (both LEFT JOINed): 'clear', 'held' or 'removed', and null without one. The
 * row outlives the upload of a picture that was taken down, so one with no upload is removed.
 */
export function faceStateSql(f: string, m: string): string {
  return `CASE WHEN ${f}.id IS NULL THEN NULL WHEN ${f}.status = 'removed' OR ${m}.key IS NULL THEN 'removed' ELSE ${pictureStateSql(m)} END`;
}

/**
 * SQL: joins `as`, the reaction of seen row `s` as the day's owner gets it, null where nobody reacted. A face shows only
 * while its picture is clear: without one the emoji stands alone, and a face taken on the spot is no reaction at all, so
 * its owner learns only that the friend looked.
 */
export function reactedJoinSql(s: string, as: string): string {
  return `LEFT JOIN LATERAL (
         SELECT CASE WHEN ${s}.reaction <> 'now' OR x.clear THEN ${s}.reaction END AS reaction,
                CASE WHEN x.clear THEN x.id END AS face_id, CASE WHEN x.clear THEN x.picture_key END AS face_key
           FROM (SELECT ff.id, ff.picture_key, COALESCE(${faceStateSql('ff', 'fm')} = 'clear', false) AS clear
                   FROM (SELECT 1) one LEFT JOIN roj_faces ff ON ff.id = ${s}.face_id LEFT JOIN media_uploads fm ON fm.key = ff.picture_key) x
       ) ${as} ON true`;
}

/** One answer for a Roj that is not there, is over, or was not shared with the reader, so it never says which. */
export function rojGone(): AppError {
  return new AppError('ROJ_NOT_FOUND', 404, 'no such Roj');
}

/** A Roj its owner takes no reactions on, from this reader or from anyone. */
export function answersClosed(): AppError {
  return new AppError('ROJ_ANSWERS_CLOSED', 403, 'its owner takes no reactions on this');
}

/** 422 INVALID_ROJ: what was sent is no Roj, or no reaction to one; `problem` says what is wrong with it. */
export function invalidRoj(problem: RojLayersProblem | 'pictures' | 'video' | 'ground' | 'card' | 'who'): AppError {
  return new AppError('INVALID_ROJ', 422, 'this Roj cannot be shared as it is', { problem });
}

/** SQL: the owner is known to be under 18. Who looked is not counted or told to them: only who answered. */
export const rojOwnerMinorSql = (owner: string): string => `EXISTS (SELECT 1 FROM users ou WHERE ou.id = ${owner} AND ${minorSql('ou')})`;
