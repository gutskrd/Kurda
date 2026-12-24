/**
 * Who may see a Roj, as SQL. Every read, write and report about somebody else's Roj asks these, so nothing shows one to a
 * person it was not shared with: it goes to the author's friends for a day, and after that only while it is in one of the
 * author's memories. The faces friends react with go the other way, to the day's owner alone. All arguments are aliases or
 * uuid expressions from this codebase, never input.
 */
import type { RojLayersProblem } from '@kurda/shared';
import { notBlockedSql } from '../friends/blocked.js';
import { pictureStateSql } from '../media/postMedia.js';
import { availableSql } from '../moderation/availability.js';
import { AppError } from '../plugins/errors.js';
import { areFriendsSql, minorSql, writtenForSql } from '../users/age.js';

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
       AND NOT EXISTS (SELECT 1 FROM media_uploads rm WHERE rm.key IN (${r}.picture_key, ${r}.face_key) AND ${pictureStateSql('rm')} <> 'clear'))`;
}

/**
 * SQL: what `author` shares with friends reaches `viewer`: accepted friends with no block either way, the author's account
 * open, not suspended and not held, and both on the right side of their country's rules, as for posts (`writtenForSql`).
 */
export function sharesWithSql(author: string, viewer: string): string {
  return `(EXISTS (SELECT 1 FROM users ra WHERE ra.id = ${author} AND ra.deleted_at IS NULL AND ra.held_at IS NULL AND ${availableSql('ra')})
       AND ${areFriendsSql(author, viewer)} AND ${notBlockedSql(author, viewer)} AND ${writtenForSql(author, viewer)})`;
}

/** SQL: `viewer`, who is not its author, may open Roj `r` now. */
export function openToSql(r: string, viewer: string): string {
  return `(${shownSql(r)} AND (${liveSql(r)} OR ${inMemorySql(r)}) AND ${sharesWithSql(`${r}.author_id`, viewer)})`;
}

/** SQL: the person behind `alias` is named to `owner` among those who opened a Roj: not once closed, suspended or blocked. */
export function namedToSql(alias: string, owner: string): string {
  return `(${alias}.deleted_at IS NULL AND ${availableSql(alias)} AND ${notBlockedSql(`${alias}.id`, owner)})`;
}

/** SQL: moderation took Roj `r` or one of its pictures down, so its own author no longer sees it either. */
export function takenDownSql(r: string): string {
  return `(${r}.status = 'removed'
       OR EXISTS (SELECT 1 FROM media_uploads rt WHERE rt.key IN (${r}.picture_key, ${r}.face_key) AND ${pictureStateSql('rt')} = 'removed'))`;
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

/** 422 INVALID_ROJ: what was sent is no Roj, or no reaction to one; `problem` says what is wrong with it. */
export function invalidRoj(problem: RojLayersProblem | 'pictures' | 'ground' | 'card'): AppError {
  return new AppError('INVALID_ROJ', 422, 'this Roj cannot be shared as it is', { problem });
}

/** SQL: the owner is known to be under 18. Who looked is not counted or told to them: only who answered. */
export const rojOwnerMinorSql = (owner: string): string => `EXISTS (SELECT 1 FROM users ou WHERE ou.id = ${owner} AND ${minorSql('ou')})`;
