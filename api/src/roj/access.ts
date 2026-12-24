/**
 * Who may see a Roj, as SQL. Every read, write and report about somebody else's Roj asks these, so nothing shows one to a
 * person it was not shared with: it goes to the author's friends for a day, and after that only while it is in one of the
 * author's memories. All arguments are aliases or uuid expressions from this codebase, never input.
 */
import { notBlockedSql } from '../friends/blocked.js';
import { pictureStateSql } from '../media/postMedia.js';
import { availableSql } from '../moderation/availability.js';
import { AppError } from '../plugins/errors.js';
import { areFriendsSql, writtenForSql } from '../users/age.js';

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

/** One answer for a Roj that is not there, is over, or was not shared with the reader, so it never says which. */
export function rojGone(): AppError {
  return new AppError('ROJ_NOT_FOUND', 404, 'no such Roj');
}
