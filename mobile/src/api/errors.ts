/**
 * User-facing error mapping: turns an {@link ApiError} into a short sentence in the reader's language, so screens
 * do not show raw strings ("request failed (500)") or repeat `kind` checks. Infrastructure kinds (network,
 * server, rate_limited) and known codes get the app's own words; other `client` and `unauthorized` messages are
 * the server's (still English) and pass through.
 *
 * The translator is a parameter because this module has no React, and it matches the web app's `describeError`,
 * so both apps give the same sentence for the same failure.
 */
import { ACCOUNT_HELD, DAILY_PLAY_USED, isMissingRoute, MAINTENANCE_CODE, MIN_SIGNUP_AGE, readDailyPlayDetails, REGION_UNAVAILABLE, signupRefusalOf, UPDATE_REQUIRED_CODE } from '@kurda/shared';
import { formatCountdown } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import type { ApiError } from './types';
import { FIELD_ERROR_VARS, PASSWORD_RULES_KEY } from '../auth/validators';
import { usernameMessage } from '../username/validate';
import { limitErrorText } from '../limits/limitCopy';
import { SUPPORT_EMAIL } from '../legal/support';

export type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/**
 * The server's refusal of a guest on account-only routes (social, public, purchasable). The gate
 * (auth/AccountGate) asks first where it can; the client watches for this code elsewhere.
 */
export const GUEST_ACCOUNT_CODE = 'GUEST_ACCOUNT';

/**
 * Server codes precise enough to say in the reader's language, starting with the auth flow, which every reader
 * meets. Codes that carry several different messages (FORBIDDEN has seven) cannot be translated from the code
 * alone, so they fall through.
 */
export const CODE_COPY: Record<string, TranslationKey> = {
  ACCOUNT_NOT_ACTIVATED: 'error.notActivated',
  LETTER_BIRD_MEMBERS: 'bundle.plus.locked',
  ACCOUNT_DISABLED: 'error.code.accountDisabled',
  CODE_EXPIRED: 'error.code.codeExpired',
  INVALID_CODE: 'error.code.invalidCode',
  // Never which of the two was wrong: that would reveal the address has an account.
  INVALID_CREDENTIALS: 'error.code.invalidCredentials',
  INVALID_TOKEN: 'error.code.invalidLink',
  // Without a wait the server named; with one, `lockedFor` says how long.
  LOCKED: 'error.code.locked',
  /*
   * Sign-in asks for the challenge after several failed attempts. None is configured in production, so show a
   * calm pause and the reset that does not wait (the login form offers it).
   */
  CAPTCHA_REQUIRED: 'error.code.captchaRequired',
  // A lesson, review or download start, when the short check was closed before it passed.
  HUMAN_CHECK_REQUIRED: 'humanCheck.needed',
  // A sensitive tag (age, gender, ethnicity) for someone not known to be 16 or over.
  AGE_16_REQUIRED: 'error.code.age16Required',
  // A new password found in a data leak: sign-up, reset and change.
  PASSWORD_BREACHED: 'error.code.passwordBreached',
  // Changing the password while signed in (POST /me/password).
  WRONG_PASSWORD: 'error.code.wrongPassword',
  // A recording the server could not read as sound alone, or one past its length limit (api media/audioCheck.ts).
  MALFORMED_AUDIO: 'error.code.malformedAudio',
  AUDIO_TOO_LONG: 'error.code.audioTooLong',
  INVALID_AUDIO: 'recorder.couldNotSave',
  VOICE_CLOSED: 'error.code.voiceClosed',
  // Stickers people make (api stickers/access.ts).
  NO_STICKER: 'error.code.madeStickerGone',
  OWN_STICKER_ADULTS: 'error.code.madeStickerAdults',
  NO_PASSWORD: 'error.code.noPassword',
  SESSION_NOT_FOUND: 'error.code.sessionNotFound',
  SIGNUP_REJECTED: 'error.code.signupRejected',
  /*
   * An address that already has an account. The server is vague on purpose so registered addresses cannot be
   * discovered; the words stay as vague and point to both ways forward.
   */
  REGISTRATION_FAILED: 'error.code.registrationFailed',
  VERIFICATION_EMAIL_LIMIT: 'error.code.verificationEmailLimit',
  VIDEO_TOO_LONG: 'roj.film.unusable',
  INVALID_VIDEO: 'roj.film.unusable',
  VIDEOS_CLOSED: 'roj.film.closed',
  VIDEOS_FOR_MEMBERS: 'roj.film.closed',
  // It went missing on the way, and the next try sends it again.
  VIDEO_NOT_ARRIVED: 'error.generic',
  VIDEO_NOT_FOUND: 'error.generic',
  // A sign-in the server wants to check before it lets it through.
  LOGIN_VERIFICATION_REQUIRED: 'error.code.loginCheck',
  INVALID_OAUTH_TOKEN: 'error.code.oauthFailed',
  OAUTH_NOT_CONFIGURED: 'error.code.oauthUnavailable',
  // Apple or Google names an address whose account here has not confirmed it yet: the password first.
  LINK_REQUIRES_VERIFIED_EMAIL: 'error.code.oauthLinkUnverified',
  // A session that has run out, however the server put it.
  UNAUTHORIZED: 'error.sessionExpired',
  INVALID_REFRESH: 'error.sessionExpired',
  REFRESH_EXPIRED: 'error.sessionExpired',
  REFRESH_REUSED: 'error.sessionExpired',
  REFRESH_RACED: 'error.sessionExpired',
  TOO_MANY_ATTEMPTS: 'error.code.tooManyAttempts',
  USERNAME_TAKEN: 'error.code.usernameTaken',
  // Age and the protections that follow from it — the browser says the same.
  UNDER_MINIMUM_AGE: 'error.code.underMinimumAge',
  INVALID_BIRTH_MONTH: 'error.code.invalidBirthMonth',
  BIRTH_DATE_ALREADY_SET: 'error.code.birthDateAlreadySet',
  VISIBILITY_NOT_ALLOWED: 'error.code.visibilityNotAllowed',
  // Below 16 a profile is for friends; the settings screen says the same sentence.
  VISIBILITY_UNDER_16: 'settings.visibility.under16Hint',
  LEARN_FIRST: 'error.code.learnFirst',
  // A guest at something only an account may do; the gate's sheet says it first, and this is the text under it.
  [GUEST_ACCOUNT_CODE]: 'error.code.guestAccount',
  // An account a person is checking before it may post or message: the same sentence as its notice (reports/HeldNotice).
  [ACCOUNT_HELD]: 'hold.title',
  // Messaging, inviting or opening the profile of an account that is suspended or banned: the same calm words everywhere.
  ACCOUNT_UNAVAILABLE: 'account.unavailable',
  // Adding a held account to a group, which waits until a person has checked it.
  CANNOT_JOIN_YET: 'error.code.cannotJoinYet',
  // A group with someone under 18 in it holds only their friends.
  GROUP_FRIENDS_ONLY: 'error.code.groupFriendsOnly',
  // A phone number, address, link or handle in a private chat with someone under 18 in it.
  CHAT_CONTACT: 'error.code.chatContact',
  // The same in the words on a day's picture, or in a memory's name.
  ROJ_CONTACT: 'roj.contact',
  // A day that ran out, was deleted or was never this reader's to see.
  ROJ_NOT_FOUND: 'roj.over',
  // Its owner takes no reactions on it, or stopped taking them while it was open here.
  ROJ_ANSWERS_CLOSED: 'roj.who.closed',
  // A copy of one's data, while there is nowhere private to keep it.
  EXPORT_NOT_AVAILABLE: 'error.code.exportNotAvailable',
  // Hevalo offline for a while: the screen over the app says the rest (maintenance/).
  MAINTENANCE: 'maintenance.title',
  // A sign-up from a country Hevalo is not offered in (shared/src/regions.ts).
  [REGION_UNAVAILABLE]: 'region.unavailable',
  // This app too old to be used: the update screen over the app says the rest (update/).
  [UPDATE_REQUIRED_CODE]: 'update.required.title',
  // A supervised teen at something a parent switched off, or while Hevalo rests for them (parental/): calm, never blaming.
  PARENTAL_BLOCKED: 'parental.off',
  PARENTAL_PAUSED: 'parental.resting',
  // A part the country the account is used from keeps closed at its age, when the refusal names no age to open at.
  CLOSED_HERE: 'here.closedSoon',
  // Connecting a parent. A wrong, used, expired or replaced code all read the same, as the server answers them.
  PARENT_CODE_INVALID: 'parental.error.code',
  PARENTAL_NOT_TEEN: 'parental.error.notTeen',
  PARENTAL_TOO_MANY_PARENTS: 'parental.error.tooManyParents',
  PARENTAL_PARENT_FULL: 'parental.error.parentFull',
  PARENTAL_ALREADY_CONNECTED: 'parental.error.alreadyConnected',
  PARENTAL_SELF: 'parental.error.self',
  // Families and child profiles (family/).
  CHILD_PROFILE: 'family.error.child',
  CHILD_PROFILE_PHONE_ONLY: 'family.error.phoneOnly',
  FAMILY_FULL: 'family.error.full',
  FAMILY_JOINS_SPENT: 'family.error.joinsSpent',
  FAMILY_CHILDREN_FULL: 'family.error.childrenFull',
  FAMILY_ALREADY_IN_ONE: 'family.error.inOne',
  FAMILY_CODE_INVALID: 'family.error.code',
  FAMILY_OWN_CODE: 'family.error.ownCode',
  FAMILY_OWNER_ONLY: 'family.error.ownerOnly',
  FAMILY_OWNER_LEAVES: 'family.error.ownerLeaves',
  FAMILY_EMAIL_UNAVAILABLE: 'family.error.email',
  FAMILY_NOT_SWITCHED: 'family.error.notSwitched',
  FAMILY_PARENT_SIGN_IN: 'family.error.parentSignIn',
  FAMILY_PIN_REQUIRED: 'family.pin.required',
  FAMILY_PIN_PROOF: 'family.pin.proof',
  CHILD_NAME_INVALID: 'family.add.nameInvalid',
  CHILD_AVATAR_INVALID: 'family.add.avatarInvalid',
  PAIRING_CODE_INVALID: 'child.code.invalid',
};
/**
 * Codes that need their details: which rule a password or username broke (`details.reason`,
 * api/src/auth/password-policy.ts and api/src/users/username.ts), and which form field the server rejected.
 * Password and username reasons use the same words as the phone's own field checks (username/validate.ts); the
 * web app matches.
 */
const PASSWORD_REASON: Record<string, TranslationKey> = {
  'too-short': 'field.passwordTooShort',
  'too-long': 'field.passwordTooLong',
  'needs-letter': 'field.passwordNeedsLetter',
  'needs-number': 'field.passwordNeedsNumber',
};

const NOT_ADULT_REASON: Record<string, TranslationKey> = {
  guest: 'family.none.guest',
  birth_month: 'family.none.birthMonth',
  email: 'family.none.email',
  minor: 'family.none.minor',
};

const NOT_PARENT_REASON: Record<string, TranslationKey> = {
  guest: 'parental.none.guest',
  birth_month: 'parental.none.birthMonth',
  email: 'parental.none.email',
};

function byReason(error: ApiError, t: Translate): string | null {
  const reason = (error.details as { reason?: unknown } | undefined)?.reason;
  const key = typeof reason === 'string' ? reason : '';
  if (error.code === 'WEAK_PASSWORD') return t(PASSWORD_REASON[key] ?? PASSWORD_RULES_KEY, FIELD_ERROR_VARS);
  if (error.code === 'INVALID_USERNAME') {
    const said = usernameMessage(key, (error.details as { chars?: unknown } | undefined)?.chars);
    return t(said.message, said.vars);
  }
  if (error.code === 'PARENTAL_FIRST_PARENT_ONLY') {
    // The first parent named, as the server sends them (a name, or the person).
    const parent = (error.details as { parent?: unknown } | undefined)?.parent;
    const person = parent && typeof parent === 'object' ? (parent as { displayName?: unknown; username?: unknown }) : null;
    const name = typeof parent === 'string' ? parent : person ? String(person.displayName || person.username || '') : '';
    return name ? t('parental.firstOnly', { name }) : t('parental.firstOnlyAnyone');
  }
  if (error.code === 'FAMILY_PIN_WRONG') {
    const left = (error.details as { triesLeft?: unknown } | undefined)?.triesLeft;
    return typeof left === 'number' ? t(left === 1 ? 'family.pin.wrongOne' : 'family.pin.wrong', { count: left }) : t('family.pin.wrongPlain');
  }
  if (error.code === 'FAMILY_PIN_LOCKED') {
    const seconds = (error.details as { retryAfterSec?: unknown } | undefined)?.retryAfterSec;
    return typeof seconds === 'number' ? lockedFor(seconds, t) : t('family.pin.wrongPlain');
  }
  if (error.code === 'FAMILY_NOT_ADULT') return t(NOT_ADULT_REASON[key] ?? 'family.error.notAdult');
  if (error.code === 'PARENTAL_NOT_PARENT') {
    // Why the account cannot add a teen yet, and so what would let it.
    return t(NOT_PARENT_REASON[key] ?? 'parental.error.notParent');
  }
  if (error.code === 'VALIDATION_ERROR') {
    // The issues name the field; an email address is the one people most often mistype.
    const issues = Array.isArray(error.details) ? (error.details as Array<{ path?: unknown }>) : [];
    const email = issues.some((i) => Array.isArray(i.path) && i.path.includes('email'));
    return t(email ? 'error.code.badEmail' : 'error.code.checkDetails');
  }
  return null;
}

/**
 * How long a locked sign-in waits, in words: "about 15 minutes", never 792 seconds. Past ten minutes it rounds up
 * to five, since the server's estimate may lift early and finer precision helps nobody.
 */
export function lockedFor(seconds: number, t: Translate): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes <= 1) return t('error.code.lockedMinute');
  if (minutes < 10) return t('error.code.lockedMinutes', { count: minutes });
  const rounded = Math.ceil(minutes / 5) * 5;
  if (rounded < 60) return t('error.code.lockedMinutes', { count: rounded });
  const hours = Math.round(minutes / 60);
  return hours <= 1 ? t('error.code.lockedHour') : t('error.code.lockedHours', { count: hours });
}

/**
 * The sentence for a country's rule (shared/src/country-rules.ts), as the web app says it: the age a closed part opens
 * at, that none does, or the age an account of one's own starts at where it is more than 13. Null for everything else.
 */
function countryCopy(error: ApiError, t: Translate): string | null {
  if (error.code === 'CLOSED_HERE') {
    const d = (error.details ?? {}) as { opensAt?: unknown; parentOpens?: unknown };
    // no age opens it: the state makes Hevalo learning only for everyone
    if (d.opensAt === null) return t('here.learningOnly');
    if (typeof d.opensAt !== 'number') return null;
    return t(d.parentOpens === true ? 'here.closedParent' : 'here.closed', { age: d.opensAt });
  }
  if (error.code === 'UNDER_MINIMUM_AGE') {
    const line = signupRefusalOf(error.details);
    if (line.minimumAge === MIN_SIGNUP_AGE) return null;
    return t(line.parentMakes ? 'age.here.refusedParent' : 'age.here.refused', { age: line.minimumAge });
  }
  return null;
}

export function describeError(error: ApiError, t: Translate): string {
  // A count limit (limits/limitCopy.ts): which limit, its number and what makes room, before any countdown, since
  // a full list of drafts does not empty by waiting.
  const limit = limitErrorText(error, t);
  if (limit) return limit;

  // A lock says how long it lasts, in the body and the Retry-After header both.
  if (error.code === 'LOCKED') {
    const inDetails = (error.details as { retryAfterSec?: unknown } | undefined)?.retryAfterSec;
    const seconds = typeof inDetails === 'number' && inDetails > 0 ? inDetails : error.retryAfterSec;
    if (seconds && seconds > 0) return lockedFor(seconds, t);
  }
  // The day's round of a game is played: the next one is hours away, not a pause of too many tries.
  if (error.code === DAILY_PLAY_USED) {
    const seconds = readDailyPlayDetails(error.details)?.retryAfterSec ?? error.retryAfterSec;
    if (seconds && seconds > 0) return t('error.code.dailyPlayUsed', { duration: formatCountdown(seconds * 1000, t) });
  }
  // A live countdown beats any sentence, so it wins when the server sent one.
  if (error.kind === 'rate_limited' && error.retryAfterSec && error.retryAfterSec > 0) {
    // A lockout is measured in minutes, not seconds.
    const wait = Math.max(1, Math.ceil(error.retryAfterSec));
    return wait >= 90
      ? t('error.tooManyRetryInMin', { minutes: Math.ceil(wait / 60) })
      : t('error.tooManyRetryIn', { seconds: wait });
  }

  // A country's rule names the age it holds to, which the code alone cannot say.
  const country = countryCopy(error, t);
  if (country) return country;

  // Otherwise a precise code beats the kind ("that code has expired" rather than "something went wrong").
  const byCode = error.code ? CODE_COPY[error.code] : undefined;
  // The support address, for the sentences that name it (an account switched off).
  if (byCode) return t(byCode, { email: SUPPORT_EMAIL });
  const reasoned = byReason(error, t);
  if (reasoned) return reasoned;
  // A route the API lacks: this build is newer than its server, and "route not found" is no sentence for a reader
  // (@kurda/shared isMissingRoute).
  if (isMissingRoute(error)) return t('error.notOnServer');
  switch (error.kind) {
    case 'network':
      return t('error.offline');
    case 'server':
      return t('error.server');
    case 'rate_limited':
      // Without a countdown, which the branch at the top already took.
      return t('error.tooMany');
    case 'unauthorized':
      // INVALID_CREDENTIALS is handled by code above, so this is a mid-session refresh failure or an uncovered
      // 401, whose own message is better than nothing.
      return error.message && error.message !== 'session expired' ? error.message : t('error.sessionExpired');
    case 'client':
    default:
      return error.message && !WORDLESS.test(error.message) ? error.message : t('error.generic');
  }
}

// What the client says when a reply carried no message of its own, such as an error page from a proxy on the way.
const WORDLESS = /^request failed \(\d+\)$/;

/**
 * The sentence `describeError` gives, unless it would pass the server's own words through (English, or not words
 * at all, like "request failed (409)"), in which case the caller's fallback is used. For screens that must stay
 * in the reader's language: sign-in, username, rewards.
 */
export function describeErrorOr(error: ApiError, t: Translate, fallback: TranslationKey): string {
  const said = describeError(error, t);
  return said === error.message || WORDLESS.test(error.message) ? t(fallback) : said;
}

/**
 * Was this call refused while a screen over the whole app says why: Hevalo offline, or this app too old to be used?
 * Screens skip their own alert then.
 */
export function isMaintenance(error: ApiError): boolean {
  return error.code === MAINTENANCE_CODE || error.code === UPDATE_REQUIRED_CODE;
}

/** Was this call refused because this app is too old to be used? The update screen is up (update/appUpdate.ts). */
export function isUpdateRequired(error: ApiError): boolean {
  return error.code === UPDATE_REQUIRED_CODE;
}

/** Does this failure look like lost connectivity? Drives the offline banner. */
export function isOffline(error: ApiError): boolean {
  return error.kind === 'network';
}

/** The server was not reached, or failed before it could take the request: what was sent is kept for a retry. */
export function notReached(error: ApiError): boolean {
  return error.kind === 'network' || error.kind === 'server';
}

/** Can the same action be meaningfully retried? */
export function isRetryable(error: ApiError): boolean {
  return error.kind === 'network' || error.kind === 'server' || error.kind === 'rate_limited';
}
