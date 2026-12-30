import { notBlockedSql } from '../friends/blocked.js';
import { writtenForSql } from '../users/age.js';
import { grownUpsSql } from './meetups.js';

/**
 * Who may read a written post beyond what its author lets them (users/age.ts `writtenForSql`), for every place that lists
 * or opens one: its tags may keep it between adults, and a post several people made together (joint/service.ts) is read
 * by whoever each of them lets read what they write, so a private account or somebody under 18 in it narrows it for all.
 */

/** SQL: everyone the post was made with lets `viewer` read them, as its author must. One made alone costs a look at a column. */
const madeForSql = (post: string, viewer: string): string =>
  `(${post}.made_with IS NULL OR NOT EXISTS (
     SELECT 1 FROM unnest(${post}.made_with) AS mw(id)
      WHERE mw.id IS DISTINCT FROM ${viewer} AND NOT (${writtenForSql('mw.id', viewer)} AND ${notBlockedSql('mw.id', viewer)})))`;

/**
 * SQL: `viewer` may read the written post `post`, wherever posts are listed: its tags let them, and so does everyone who
 * wrote it, alone or with others. The rule for a writer stands here once for all of them, since these statements are
 * long, and the database works through every word of one before it answers.
 */
export const readableSql = (post: string, viewer: string): string =>
  `(${grownUpsSql(post, viewer)} AND NOT EXISTS (
     SELECT 1 FROM unnest(array_append(${post}.made_with, ${post}.author_id)) AS w(id)
      WHERE w.id IS DISTINCT FROM ${viewer} AND NOT (${writtenForSql('w.id', viewer)} AND ${notBlockedSql('w.id', viewer)})))`;

/** SQL, beside `writtenForSql` where the author is asked about already: the rest of `readableSql`. */
export const postOpenSql = (post: string, viewer: string): string => `(${grownUpsSql(post, viewer)} AND ${madeForSql(post, viewer)})`;

/** The same for one post opened by its link, which a visitor of the website without an account may read, as any page there. */
export const linkedPostOpenSql = (post: string, viewer: string): string =>
  `((${viewer} IS NULL OR ${grownUpsSql(post, viewer)}) AND ${madeForSql(post, viewer)})`;

/** SQL: `person` wrote the post `post`, alone or with others. */
export const inPostSql = (post: string, person: string): string => `(${post}.author_id = ${person} OR ${post}.made_with @> ARRAY[${person}]::uuid[])`;
