/**
 * Contact details in private chats. Where someone not known to be an adult takes part, as writer or reader, a message
 * may carry no phone number, email address, link or handle elsewhere (shared `contactDetails`, what every letter is held
 * to), so nobody is drawn off to a place nobody looks after. The "@name" of somebody in the chat is a mention, not a handle.
 * Such a message is not sent: its writer is told why, and a moderator is shown that it was tried (moderation/service.ts
 * `flagContactDetails`).
 */
import type pg from 'pg';
import { contactDetails, mentionNames } from '@kurda/shared';
import type { HeldContact } from '../moderation/service.js';
import { AppError } from '../plugins/errors.js';
import { notKnownAdultSql } from '../users/age.js';

/** What flagging a held message needs from moderation. */
export interface ContactFlags {
  flagContactDetails?(userId: string, held: HeldContact): Promise<unknown>;
}

/** 422 CHAT_CONTACT: the message carried contact details into a chat with someone under 18, and was not sent. */
export function chatContactRefused(): AppError {
  return new AppError('CHAT_CONTACT', 422, 'phone numbers, email addresses, links and handles can’t be shared in chats with under-18s');
}

/**
 * Who of the people around `text` is not known to be an adult: its writer, and anyone `readersSql` selects (the ids of
 * everyone else who would read it, with `$1` the writer and `params` from `$2`).
 */
export async function contactAges(
  db: Pick<pg.Pool, 'query'>,
  input: { writerId: string; readersSql: string; params: readonly unknown[] },
): Promise<{ writer: boolean; reader: boolean }> {
  const ages = await db.query<{ writer: boolean | null; reader: boolean | null }>(
    `SELECT (SELECT ${notKnownAdultSql('w')} FROM users w WHERE w.id = $1) AS writer,
            (SELECT bool_or(${notKnownAdultSql('r')}) FROM users r WHERE r.id IN (${input.readersSql})) AS reader`,
    [input.writerId, ...input.params],
  );
  const row = ages.rows[0];
  return { writer: row?.writer === true, reader: row?.reader === true };
}

/** Which of the names a text calls are of the chat itself: its writer, or one of its readers (as `contactAges` takes them). */
async function namesHere(db: Pick<pg.Pool, 'query'>, input: { writerId: string; text: string; readersSql: string; params: readonly unknown[] }): Promise<string[]> {
  const names = mentionNames(input.text);
  if (names.length === 0) return [];
  const found = await db.query<{ name: string }>(
    `SELECT lower(u.username::text) AS name FROM users u
      WHERE u.username = ANY($${input.params.length + 2}::citext[]) AND u.deleted_at IS NULL AND (u.id = $1 OR u.id IN (${input.readersSql}))`,
    [input.writerId, ...input.params, names],
  );
  return found.rows.map((r) => r.name);
}

/** Shows a moderator that contact details were tried; a failed flag is logged and never lets the text through. */
export async function flagHeldContact(
  flags: ContactFlags | undefined,
  writerId: string,
  held: HeldContact,
  log?: { warn(obj: unknown, msg: string): void },
): Promise<void> {
  await flags?.flagContactDetails?.(writerId, held).catch((err: unknown) => log?.warn({ err, userId: writerId }, 'held contact details not flagged'));
}

/**
 * Refuses `text` from `writerId` with CHAT_CONTACT when it carries contact details and the chat holds someone not known
 * to be an adult (`contactAges`). The flag is written before the refusal.
 */
export async function refuseContactDetails(
  db: Pick<pg.Pool, 'query'>,
  flags: ContactFlags | undefined,
  input: { writerId: string; text: string; targetType: 'dm_message' | 'group_message'; readersSql: string; params: readonly unknown[] },
  log?: { warn(obj: unknown, msg: string): void },
): Promise<void> {
  if (contactDetails(input.text).length === 0) return;
  const { writer, reader } = await contactAges(db, input);
  if (!writer && !reader) return;
  const kinds = contactDetails(input.text, await namesHere(db, input));
  if (kinds.length === 0) return;
  await flagHeldContact(flags, input.writerId, { targetType: input.targetType, kinds, minorTarget: reader }, log);
  throw chatContactRefused();
}
