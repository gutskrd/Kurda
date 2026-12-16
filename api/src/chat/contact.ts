/**
 * Contact details in private chats. Where someone not known to be an adult takes part, as writer or reader, a message
 * may carry no phone number, email address, link or handle elsewhere (shared `contactDetails`, what every letter is held
 * to), so nobody is drawn off to a place nobody looks after. Such a message is not sent: its writer is told why, and a
 * moderator is shown that it was tried (moderation/service.ts `flagContactDetails`).
 */
import type pg from 'pg';
import { contactDetails } from '@kurda/shared';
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
 * Refuses `text` from `writerId` with CHAT_CONTACT when it carries contact details and the chat holds someone not known
 * to be an adult; `readersSql` selects the ids of everyone else who would read it, with `$1` the writer. The flag is
 * written before the refusal, and a failed flag never lets the message through.
 */
export async function refuseContactDetails(
  db: Pick<pg.Pool, 'query'>,
  flags: ContactFlags | undefined,
  input: { writerId: string; text: string; targetType: HeldContact['targetType']; readersSql: string; params: readonly unknown[] },
  log?: { warn(obj: unknown, msg: string): void },
): Promise<void> {
  const kinds = contactDetails(input.text);
  if (kinds.length === 0) return;
  const ages = await db.query<{ writer: boolean | null; reader: boolean | null }>(
    `SELECT (SELECT ${notKnownAdultSql('w')} FROM users w WHERE w.id = $1) AS writer,
            (SELECT bool_or(${notKnownAdultSql('r')}) FROM users r WHERE r.id IN (${input.readersSql})) AS reader`,
    [input.writerId, ...input.params],
  );
  const { writer, reader } = ages.rows[0] ?? { writer: null, reader: null };
  if (!writer && !reader) return;
  await flags
    ?.flagContactDetails?.(input.writerId, { targetType: input.targetType, kinds, minorTarget: reader === true })
    .catch((err: unknown) => log?.warn({ err, userId: input.writerId }, 'held contact details not flagged'));
  throw chatContactRefused();
}
