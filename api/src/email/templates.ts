/**
 * Transactional emails, each written in every app language (copy/) as a subject and a plain-text body with `{var}`
 * placeholders; an unknown locale gets English. The designed version is read from the same text (`designOf`), so the
 * two never differ and a new template needs only its text, its picture and, with a link, the button's label. The look
 * is layout.ts.
 */
import { APP_LOCALE_CODES, PROVIDER, isAppLocale, localeDir, localeFromTag, persianDigits, type AppLocale } from '@kurda/shared';
import { renderEmailHtml, type EmailBlock, type EmailDesign, type EmailPicture, type Inline } from './layout.js';
import { ar } from './copy/ar.js';
import { ckb } from './copy/ckb.js';
import { de } from './copy/de.js';
import { en } from './copy/en.js';
import { es } from './copy/es.js';
import { fa } from './copy/fa.js';
import { fr } from './copy/fr.js';
import { ku } from './copy/ku.js';
import { nl } from './copy/nl.js';
import { sv } from './copy/sv.js';
import { tr } from './copy/tr.js';

export const EMAIL_TEMPLATES = [
  'verify-email',
  'verify-email-code',
  'password-reset',
  'password-changed',
  'username-changed',
  /*
   * The team correcting an account (admin/account-details.ts): what its name and username are now; to a new address, the
   * link that moves the account there; and to the old one, that it is about to move and how to stop it.
   */
  'details-corrected',
  'email-move',
  'email-moving',
  'oauth-no-password',
  'deletion-notice',
  /** To moderators, for a P0 report. Holds nothing of the report, since email is not a safe place for it; the link is the message. */
  'moderation-urgent',
  /*
   * To someone who sent a copyright notice, usually not a member, so email is the only way to reach them: the
   * receipt (DSA Art. 16(4)), the decision (Art. 16(5)), and the counter-notice copy the DMCA (§512(g)(2)(B)) asks
   * for. Plain text only, kept as sent.
   */
  'copyright-received',
  'copyright-removed',
  /*
   * Upheld with nothing to take down: the notice was about a profile or its link matched nothing, and the decision
   * acted on the account. It asks for the exact link if the material is still up.
   */
  'copyright-upheld',
  'copyright-kept',
  'copyright-counter-notice',
  /*
   * Security notices: plain text, with nothing the person signing in chose (such as the device's name), since they may
   * not be the owner.
   */
  'new-sign-in',
  'sign-in-attempts',
  /** A session ended because its key turned up on another device. */
  'session-ended',
  /**
   * To superadmins when the security log records something critical. Names the kinds of event and counts, never an
   * address or account; those stay in the log behind the console's sign-in.
   */
  'security-alert',
  /*
   * The statement of reasons for a suspension or a ban, emailed because a locked-out person cannot open the inbox:
   * what the moderator wrote, the rule, until when, what happens to what they shared, how it came about, and how to
   * ask for a review. `content` and `review` arrive in the reader's language (moderation/ban-email.ts).
   */
  'account-suspended',
  'account-closed',
  /** To a parent a teen disconnected from parental controls: the one change a parent must not miss. */
  'parental-ended',
  /** To a teen's parents when another parent connects, so a second account cannot join unseen. */
  'parental-parent-added',
  /** To a parent whose teen asked to stop their supervision, which ends days later: told at once, so it is never a surprise. */
  'parental-leave-requested',
  /**
   * To a parent, right after they make a child profile: the confirming step of their consent, so it goes for every
   * profile, with what is kept and why, and a way to delete it at once.
   */
  'family-child-added',
  /** To a parent a month before an unused child profile is deleted, with a way to keep it. */
  'family-child-unused',
  /**
   * To a Hevalo+ member before their phone's app store charges them: days before a free week ends, days before a
   * yearly or six-month plan renews, and once a year to a plan paid by the month (iap/reminders.ts). Each links the
   * store's own subscriptions page and never names a price, which only the store knows.
   */
  'plus-trial-ends',
  'plus-renews',
  'plus-renews-half',
  'plus-anniversary',
] as const;
export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number];

/** Every app language has its own copy of every email. */
export const EMAIL_LOCALES = APP_LOCALE_CODES;
export type EmailLocale = AppLocale;

/** Which copy a reader gets: their app language, a browser tag's language (`de-AT` is German), or else English. */
export function emailLocaleFor(locale: string | null | undefined): EmailLocale {
  return isAppLocale(locale) ? locale : (localeFromTag(locale) ?? 'en');
}

export interface RenderedEmail {
  subject: string;
  /** always sent — what a program that refuses HTML shows */
  text: string;
  /** the designed email, read from the same text */
  html: string;
}

/** One email in one language: its subject, the plain text its design is read from, and its button's words when it has one. */
export interface EmailCopy {
  subject: string;
  text: string;
  button?: string;
}

/** A language's emails, and the footer's two lines: where to write, and the link again for a button that will not press. */
export interface EmailLanguage {
  emails: Record<EmailTemplate, EmailCopy>;
  /** "Need a hand? Write to {email}." */
  help: string;
  /** "If the button doesn’t work, copy this link:" */
  fallback: string;
}

const COPY: Record<EmailLocale, EmailLanguage> = { en, ku, ckb, de, nl, fr, es, sv, tr, ar, fa };

/** `{name}` placeholders. */
const TOKEN_RE = /\{(\w+)\}/g;

/*
 * In right-to-left text a filled-in name, address, time or number is set apart with first-strong isolates, so it keeps
 * its own direction and the punctuation around it stays where the sentence put it, in the plain text as in the design.
 * A value alone on its line needs none: the line takes its direction from it.
 */
const FSI = '\u2068';
const PDI = '\u2069';

/** The numbers a sentence counts with, which Persian writes in its own digits like the rest of the text; a code stays as typed. */
const COUNTS: ReadonlySet<string> = new Set(['graceDays', 'holdDays']);

function inDigitsOf(locale: EmailLocale, vars: Record<string, string>): Record<string, string> {
  if (locale !== 'fa') return vars;
  return Object.fromEntries(Object.entries(vars).map(([key, value]) => [key, COUNTS.has(key) ? persianDigits(value) : value]));
}

function aloneOnItsLine(text: string, at: number, length: number): boolean {
  return (at === 0 || text[at - 1] === '\n') && (at + length === text.length || text[at + length] === '\n');
}

function interpolate(template: string, vars: Record<string, string>, rtl = false): string {
  return template.replace(TOKEN_RE, (whole, key: string, at: number) => {
    if (!(key in vars)) return whole;
    return rtl && !aloneOnItsLine(template, at, whole.length) ? FSI + vars[key]! + PDI : vars[key]!;
  });
}

// The designed email, read from the text.

/**
 * The thing each email opens with; the words, the button's included, are each language's copy. A decision, a notice of
 * law or anything else that weighs on the reader comes without one: a picture there would play down what it says.
 */
const PICTURE: Record<EmailTemplate, EmailPicture | null> = {
  'verify-email': 'letter',
  'verify-email-code': 'letter',
  'password-reset': 'key',
  'password-changed': 'key',
  'username-changed': 'letter',
  'details-corrected': 'letter',
  'email-move': 'letter',
  'email-moving': 'rooster',
  'oauth-no-password': 'key',
  // there is time yet to come back
  'deletion-notice': 'tea',
  'moderation-urgent': null,
  'copyright-received': null,
  'copyright-removed': null,
  'copyright-upheld': null,
  'copyright-kept': null,
  'copyright-counter-notice': null,
  // he calls out when somebody comes to the gate
  'new-sign-in': 'rooster',
  'sign-in-attempts': 'rooster',
  'session-ended': 'key',
  'security-alert': null,
  'account-suspended': null,
  'account-closed': null,
  'parental-ended': null,
  'parental-parent-added': 'hen',
  'parental-leave-requested': 'tea',
  'family-child-added': 'hen',
  'family-child-unused': 'hen',
  'plus-trial-ends': 'tea',
  'plus-renews': 'tea',
  'plus-renews-half': 'tea',
  'plus-anniversary': 'tea',
};

/** Paragraphs longer than this are left-aligned; centred they would be a ragged block. */
const CENTRED_UP_TO = 220;

/**
 * A paragraph as the layout takes it: plain words throughout (the layout escapes them), except the two things a
 * sentence may link, `{link}` and the `{contact}` address.
 */
function sentence(template: string, vars: Record<string, string>, rtl: boolean): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of template.matchAll(TOKEN_RE)) {
    const key = m[1]!;
    if (!(key in vars)) continue;
    out.push(template.slice(last, m.index));
    const value = vars[key]!;
    const isolated = rtl && !aloneOnItsLine(template, m.index, m[0].length);
    if (isolated) out.push(FSI);
    out.push(key === 'link' ? { link: value } : key === 'contact' ? { mailto: value } : value);
    if (isolated) out.push(PDI);
    last = m.index + m[0].length;
  }
  out.push(template.slice(last));
  return out.filter((part) => part !== '');
}

/** Lines that are kept as lines: a list, somebody's statement, or `Label: {value}` on every line. */
function keepsItsLines(chunk: string): boolean {
  if (chunk === '{list}' || chunk.includes('{statement}')) return true;
  return chunk.includes('\n') && chunk.split('\n').every((line) => /^[^\s:{}][^:{}]{0,30}:\s*\{\w+\}$/.test(line));
}

/** A signature: one short line that names Hevalo and is not a sentence, such as "The Hevalo team". */
const SIGNATURE = /^[^\n{}.!?:؟]{0,60}Hevalo[^\n{}.!?:؟]{0,60}$/;

/**
 * Reads the design from the text: blank lines separate paragraphs, a lone `{code}` is the code, a lone `{link}` or
 * one ending a line after a colon is the button, a last paragraph that is a signature goes in the footer, and
 * whatever follows the button or code is the small print.
 */
function designOf(template: EmailTemplate, locale: EmailLocale, entry: EmailCopy, vars: Record<string, string>): EmailDesign {
  const rtl = localeDir(locale) === 'rtl';
  const picture = PICTURE[template];
  const chunks = entry.text
    .split(/\n{2,}/)
    .map((c) => c.trim())
    .filter((c) => c !== '');
  const last = chunks.at(-1);
  const signoff = chunks.length > 1 && last !== undefined && SIGNATURE.test(last) ? interpolate(chunks.pop()!, vars, rtl) : undefined;

  const label = entry.button ?? COPY.en.emails[template].button ?? interpolate(entry.subject, vars, rtl);
  const button = (): EmailBlock => ({ kind: 'button', label, href: vars.link ?? '{link}' });
  const blocks: EmailBlock[] = [];
  let acted = false;
  let centred = true;
  let preheader: string | undefined;
  for (const chunk of chunks) {
    if (chunk === '{code}') {
      blocks.push({ kind: 'code', code: vars.code ?? '{code}' });
      acted = true;
      continue;
    }
    if (chunk === '{link}') {
      blocks.push(button());
      acted = true;
      continue;
    }
    if (keepsItsLines(chunk)) {
      blocks.push({ kind: 'details', lines: chunk.split('\n').map((line) => interpolate(line, vars, rtl)) });
      centred = false;
      continue;
    }
    // hard-wrapped lines of one paragraph are one paragraph
    const flowed = chunk.replace(/\s*\n\s*/g, ' ');
    const closing = /^(.*[:：])\s*\{link\}$/.exec(flowed);
    const words = closing ? closing[1]! : flowed;
    if (words.length > CENTRED_UP_TO) centred = false;
    // the line an inbox shows beside the subject: the first that is not the greeting ("Hello {username}," or "Hola, {username}:")
    const greeting = words.includes('{username}') && /^[^.!?¿¡؟]{1,40}[,،:]$/.test(words);
    if (preheader === undefined && !greeting) preheader = interpolate(words, vars, rtl);
    blocks.push({ kind: 'text', parts: sentence(words, vars, rtl), ...(acted ? { quiet: true } : {}) });
    if (closing) {
      blocks.push(button());
      acted = true;
    }
  }
  return {
    brand: 'hevalo',
    lang: locale,
    dir: rtl ? 'rtl' : 'ltr',
    title: interpolate(entry.subject, vars, rtl),
    ...(preheader !== undefined ? { preheader } : {}),
    ...(picture ? { picture } : {}),
    // A bracketed reference belongs to the subject, where a reader searches for it, not the heading.
    heading: interpolate(entry.subject.replace(/\s*\(\{\w+\}\)\s*$/, ''), vars, rtl),
    blocks,
    align: centred ? 'center' : 'start',
    ...(signoff !== undefined ? { signoff } : {}),
    help: { text: COPY[locale].help, email: PROVIDER.userContact.email },
    ...(blocks.some((b) => b.kind === 'button') ? { fallback: COPY[locale].fallback } : {}),
  };
}

/** Render a template in a locale (fallback English), interpolating `values`. */
export function renderEmail(
  template: EmailTemplate,
  locale: EmailLocale,
  values: Record<string, string> = {},
): RenderedEmail {
  const known = COPY[locale] ? locale : 'en';
  const vars = inDigitsOf(known, values);
  const entry = COPY[known].emails[template];
  const rtl = localeDir(known) === 'rtl';
  return {
    subject: interpolate(entry.subject, vars, rtl),
    text: interpolate(entry.text, vars, rtl),
    html: renderEmailHtml(designOf(template, known, entry, vars)),
  };
}
