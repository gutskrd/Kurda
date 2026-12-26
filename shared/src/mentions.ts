/**
 * Mentions: "@name" in a bio, a post, a comment or a chat message, for somebody on Hevalo who lets themselves be mentioned.
 * The server keeps who each name stood for when it was written (api social/mentions.ts), so a name stays theirs after they
 * change it; the apps draw those names green and open the person. Any other "@name" is only text.
 */
import { USERNAME_MAX, USERNAME_MIN, normalizeUsername } from './username.js';

/** Who may mention somebody. Strangers never mention somebody under 18, whatever they chose. */
export const MENTION_RULES = ['everyone', 'friends', 'nobody'] as const;
export type MentionRule = (typeof MENTION_RULES)[number];

/** Where a mention can stand. `image` is an old picture post. */
export const MENTION_PLACES = ['bio', 'post', 'image', 'comment', 'image_comment', 'message', 'group_message'] as const;
export type MentionPlace = (typeof MENTION_PLACES)[number];

/** How many people one text can mention; a name after that is only text. */
export const MENTIONS_MAX = 10;

/** Somebody a text mentions: the name as it stands there, lowercase, and whose it is. */
export interface Mention {
  name: string;
  userId: string;
}

/** Somebody offered while an "@" is typed. */
export interface MentionPerson {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

const LETTER = 'A-Za-z0-9ÇÊÎŞÛçêîşû';
/** A letter of the Latin alphabet, which would make the "@" part of an address or the name a longer word. */
const WORD = 'A-Za-z0-9_\\u00C0-\\u024F';
/** An "@" that no word runs into, and a username after it that no word or address goes on from. Another alphabet may stand against both. */
const NAMES = new RegExp(`(^|[^${WORD}.@-])@([${LETTER}]+(?:[._][${LETTER}]+)*)(?![${WORD}@]|[.][${WORD}])`, 'g');

interface Found {
  name: string;
  /** Where the "@" stands, and where the name ends. */
  from: number;
  to: number;
}

function namesIn(text: string): Found[] {
  if (!text.includes('@')) return [];
  const found: Found[] = [];
  for (const m of text.matchAll(NAMES)) {
    const from = m.index + m[1]!.length;
    if (m[2]!.length >= USERNAME_MIN && m[2]!.length <= USERNAME_MAX) found.push({ name: normalizeUsername(m[2]), from, to: from + 1 + m[2]!.length });
  }
  return found;
}

/** The names a text calls with an "@", each once, `MENTIONS_MAX` at most. */
export function mentionNames(text: string): string[] {
  return [...new Set(namesIn(text.normalize('NFC')).map((n) => n.name))].slice(0, MENTIONS_MAX);
}

/** A stretch of a text: plain, or the "@name" of somebody it mentions. */
export interface MentionPart {
  text: string;
  userId?: string;
}

/** A text in stretches, the names in `mentions` apart from the rest. A text without any is one stretch as it stands. */
export function mentionParts(text: string, mentions: readonly Mention[] | null | undefined): MentionPart[] {
  if (!mentions?.length) return [{ text }];
  const whose = new Map(mentions.map((m) => [m.name, m.userId]));
  const whole = text.normalize('NFC');
  const parts: MentionPart[] = [];
  let at = 0;
  for (const { name, from, to } of namesIn(whole)) {
    const userId = whose.get(name);
    if (userId === undefined) continue;
    if (from > at) parts.push({ text: whole.slice(at, from) });
    parts.push({ text: whole.slice(from, to), userId });
    at = to;
  }
  if (at === 0) return [{ text }];
  if (at < whole.length) parts.push({ text: whole.slice(at) });
  return parts;
}

/** `text` with the "@name" of each of these people taken out, for a check on what is left. */
export function withoutMentions(text: string, names: readonly string[]): string {
  const known = new Set(names.map(normalizeUsername));
  return known.size === 0
    ? text
    : mentionParts(text, [...known].map((name) => ({ name, userId: name })))
        .map((part) => (part.userId === undefined ? part.text : ' '))
        .join('');
}

/** The "@" being typed: where it stands, and what follows it up to the caret. */
export interface MentionTyped {
  from: number;
  query: string;
}

/** A name of either kind while it is typed: a username, or the name somebody goes by in any alphabet. */
const TYPED = new RegExp(`(?:^|[^${WORD}.@-])@([\\p{L}\\p{M}\\p{N}._]{0,${USERNAME_MAX}})$`, 'u');

/** The "@name" the caret stands in or right after, or null. */
export function mentionTyped(text: string, caret: number): MentionTyped | null {
  const typed = TYPED.exec(text.slice(Math.max(0, caret - USERNAME_MAX * 2), caret));
  return typed ? { from: caret - typed[1]!.length - 1, query: typed[1]! } : null;
}

/** The text and caret once `username` is chosen for the "@" being typed: the name and a space, whatever was typed replaced. */
export function putMention(text: string, typed: MentionTyped, username: string): { text: string; caret: number } {
  const rest = text.slice(typed.from + 1 + typed.query.length);
  const put = `@${username}`;
  const space = /^\s/.test(rest) ? '' : ' ';
  return { text: `${text.slice(0, typed.from)}${put}${space}${rest}`, caret: typed.from + put.length + 1 };
}
