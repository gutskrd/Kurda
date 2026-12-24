/** SQL for who may sit in a circle together, as learning together's rules say (together/service.ts). */
import { notBlockedSql } from '../friends/blocked.js';
import { letterBandSql } from '../letters/service.js';
import { areFriendsSql } from '../users/age.js';

/** SQL: `a` and `b` are in the same family. */
export function sameFamilySql(a: string, b: string): string {
  return `EXISTS (SELECT 1 FROM family_members fa JOIN family_members fb ON fb.family_id = fa.family_id WHERE fa.user_id = ${a} AND fb.user_id = ${b})`;
}

/** SQL: the band in which the person behind `alias` meets strangers in a circle; NULL for a guest or an unknown age. */
function circleBandSql(alias: string): string {
  return `(CASE WHEN ${alias}.guest THEN NULL ELSE ${letterBandSql(alias)} END)`;
}

/**
 * SQL: the people behind `a` and `b` (users aliases) may share a circle. Never NULL, since a missing band must count
 * as "no" where the checks below ask `NOT` of it.
 */
export function mayShareSql(a: string, b: string): string {
  return `COALESCE(${notBlockedSql(`${a}.id`, `${b}.id`)} AND (${sameFamilySql(`${a}.id`, `${b}.id`)}
    OR (${a}.kind <> 'child' AND ${b}.kind <> 'child' AND (${areFriendsSql(`${a}.id`, `${b}.id`)} OR ${circleBandSql(a)} = ${circleBandSql(b)}))), false)`;
}
