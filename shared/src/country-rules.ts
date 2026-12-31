/**
 * Rules some countries set on what children and teens may use online, applied by where an account is used from (the
 * country the network edge stamps on its requests, never the flag a member picks for their profile) and the birth
 * month they gave. Two kinds: the parts of Hevalo where people reach each other close below an age, or for everyone in
 * a few US states (`SOCIAL_RULES`), and an account of one's own starts later than at 13 (`SIGNUP_AGES`). Learning never
 * closes. Shared so the server enforces, and both apps explain, the same lines from the same day;
 * docs/privacy/regions.md says why each is here.
 */
import { ageInYears, isPlausibleBirthMonth, MIN_CHILD_PROFILE_AGE, MIN_SIGNUP_AGE, type BirthMonth } from './age.js';
import type { ParentalSwitch } from './parental.js';

/** The parts of Hevalo where people reach each other, named as a parent's switches name them. */
export const SOCIAL_PARTS = ['chat', 'letters', 'posts', 'games', 'friends'] as const satisfies readonly ParentalSwitch[];
export type SocialPart = (typeof SOCIAL_PARTS)[number];

export interface SocialRule {
  /** ISO 3166-1 alpha-2, as the network edge names the country */
  country: string;
  /** ISO 3166-2, for a rule that holds in one state of `country` only; it comes before a rule for the whole country */
  subdivision?: string;
  /** the parts stay closed for anyone younger than this; null closes them at every age */
  opensAt: number | null;
  closes: readonly SocialPart[];
  /** the first day (UTC) the rule applies, as YYYY-MM-DD; null once in force */
  from: string | null;
  /** a parent's consent opens the parts: a live parent link, which a parent accepts in their own account */
  parentOpens: boolean;
  /** the Home wall reads newest first only and ends where the last few days end, with no ranked order */
  feedEnds: boolean;
}

/** Every social part: the countries that keep a social network from younger users altogether. */
const ALL: readonly SocialPart[] = SOCIAL_PARTS;

/** One rule per country; docs/privacy/regions.md gives the law behind each line. */
export const SOCIAL_RULES: readonly SocialRule[] = [
  // Law 5651 as amended in 2026: no social network for under-15s, existing accounts included
  { country: 'TR', opensAt: 15, closes: ALL, from: null, parentOpens: false, feedEnds: false },
  // the minimum age of 15 for profiles, posts, comments, likes and followers, with existing accounts locked
  { country: 'GR', opensAt: 15, closes: ALL, from: '2027-01-01', parentOpens: false, feedEnds: false },
  // the child digital safety law: no accounts under 15 and restricted ones to 18
  { country: 'AE', opensAt: 18, closes: ALL, from: null, parentOpens: false, feedEnds: false },
  // the under-16 ban with a guardian's consent to 18
  { country: 'AZ', opensAt: 18, closes: ALL, from: null, parentOpens: false, feedEnds: false },
  // the social media minimum age: Hevalo stays a learning service there, so no letters to strangers and a wall with an end
  { country: 'AU', opensAt: 16, closes: ['letters'], from: null, parentOpens: false, feedEnds: true },
  // a parent's consent below 14 (personal information protection)
  { country: 'KR', opensAt: 14, closes: ALL, from: null, parentOpens: true, feedEnds: false },
  // a parent's consent below 14 (Quebec, applied across Canada since the province cannot be told)
  { country: 'CA', opensAt: 14, closes: ALL, from: null, parentOpens: true, feedEnds: false },
  // verifiable parental consent for everyone under 18 (digital personal data protection)
  { country: 'IN', opensAt: 18, closes: ALL, from: '2027-05-13', parentOpens: true, feedEnds: false },
  // a checked age for every account holder and a parent's consent below 18 (HB 1126): learning only, for everyone
  { country: 'US', subdivision: 'US-MS', opensAt: null, closes: ALL, from: null, parentOpens: false, feedEnds: false },
  // a checked age for every account holder and a parent's consent below 18 (HB 1891): learning only, for everyone
  { country: 'US', subdivision: 'US-TN', opensAt: null, closes: ALL, from: null, parentOpens: false, feedEnds: false },
  // a checked age for every account holder and a parent's consent below 16 (SB 351): learning only, for everyone
  { country: 'US', subdivision: 'US-GA', opensAt: null, closes: ALL, from: null, parentOpens: false, feedEnds: false },
];

export interface SignupAge {
  country: string;
  /** the youngest age at which a person may make their own account there */
  age: number;
  from: string | null;
  /** below `age` a parent may make a child profile for them, which becomes their account with the parent linked */
  parentMakes: boolean;
}

/** Countries where an account of one's own starts later than MIN_SIGNUP_AGE. */
export const SIGNUP_AGES: readonly SignupAge[] = [
  { country: 'KR', age: 14, from: null, parentMakes: true },
  { country: 'CA', age: 14, from: null, parentMakes: true },
  { country: 'IN', age: 18, from: '2027-05-13', parentMakes: false },
];

/** What the apps are told about the rule that applies to the person signed in, so they can say why a part is closed. */
export interface SocialRuleState {
  country: string;
  /** the state the rule holds in, for a rule of one state only */
  subdivision: string | null;
  /** null: closed at every age, so no birthday opens the parts */
  opensAt: number | null;
  closes: SocialPart[];
  parentOpens: boolean;
  feedEnds: boolean;
}

/** Where the person signed in is using Hevalo from, as /me tells the apps: the country and what it asks of them. */
export interface HereView {
  country: string | null;
  /** the state within the country, kept only where a rule names it */
  subdivision: string | null;
  /** the youngest age for an account of one's own there */
  signupAge: number;
  /** a parent's child profile is for ages up to but not including this */
  childProfileUntil: number;
  /** the rule that closes parts of Hevalo for this person, or null */
  social: SocialRuleState | null;
}

/** The age line a sign-up was refused at, and whether a parent's child profile is the way in meanwhile. */
export interface SignupRefusal {
  minimumAge: number;
  parentMakes: boolean;
}

/** Reads UNDER_MINIMUM_AGE's details, falling back to the plain line of 13 when they are missing or malformed. */
export function signupRefusalOf(details: unknown, now: Date = new Date()): SignupRefusal {
  const d = (details && typeof details === 'object' ? details : {}) as { minimumAge?: unknown; country?: unknown };
  const asked = typeof d.minimumAge === 'number' && Number.isInteger(d.minimumAge) && d.minimumAge > MIN_SIGNUP_AGE && d.minimumAge <= 21;
  const minimumAge = asked ? (d.minimumAge as number) : MIN_SIGNUP_AGE;
  const country = typeof d.country === 'string' ? d.country : null;
  return { minimumAge, parentMakes: minimumAge === MIN_SIGNUP_AGE || childProfileUntil(country, now) >= minimumAge };
}

/** A country code as the edge stamps it, or null for none, unknown (XX) or Tor (T1). */
export function ruleCountry(country: string | null | undefined): string | null {
  if (typeof country !== 'string') return null;
  const code = country.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'T1' ? code : null;
}

/** Whether any rule for `country` holds in one of its states only, so the apps ask the website's edge which state they are in. */
export function asksSubdivision(country: string | null | undefined): boolean {
  const code = ruleCountry(country);
  return !!code && SOCIAL_RULES.some((r) => r.country === code && r.subdivision !== undefined);
}

/**
 * The state a rule names, as ISO 3166-2, for a visitor in `country` whose edge read the state `region` (either 'TN' or
 * 'US-TN'); null for any other state, so a state no rule names is never kept.
 */
export function ruleSubdivision(country: string | null | undefined, region: string | null | undefined): string | null {
  const code = ruleCountry(country);
  if (!code || typeof region !== 'string') return null;
  const part = region.trim().toUpperCase();
  const full = part.includes('-') ? part : `${code}-${part}`;
  return SOCIAL_RULES.some((r) => r.country === code && r.subdivision === full) ? full : null;
}

/** Where the website's edge answers which state a visit comes from, as `{ subdivision }` (web/src/worker.ts). */
export const PLACE_PATH = '/place';

/** Whether a rule starting on `from` (YYYY-MM-DD, UTC) is in force at `now`. */
export function inForce(from: string | null, now: Date = new Date()): boolean {
  return from === null || now.getTime() >= Date.parse(`${from}T00:00:00Z`);
}

/**
 * The social rule that applies to someone of `birth` using Hevalo from `country` (and, where a rule names one, the
 * state `subdivision`) at `now`, or null. A state's rule comes before the country's. A rule for every age holds
 * whatever the birth month; an age rule holds nothing for an unknown one, since such an account is asked for it before
 * it may write anything and is treated as a minor's meanwhile. `supervised` is a live parent link, which opens what a
 * parent's consent opens.
 */
export function socialRuleFor(
  country: string | null | undefined,
  birth: BirthMonth | null,
  supervised: boolean,
  now: Date = new Date(),
  subdivision: string | null = null,
): SocialRuleState | null {
  const code = ruleCountry(country);
  if (!code) return null;
  const state = ruleSubdivision(code, subdivision);
  const rule =
    (state ? SOCIAL_RULES.find((r) => r.subdivision === state && inForce(r.from, now)) : undefined) ??
    SOCIAL_RULES.find((r) => r.country === code && r.subdivision === undefined);
  if (!rule || !inForce(rule.from, now)) return null;
  if (rule.opensAt !== null && (!birth || ageInYears(birth, now) >= rule.opensAt)) return null;
  if (rule.parentOpens && supervised) return null;
  return {
    country: rule.country,
    subdivision: rule.subdivision ?? null,
    opensAt: rule.opensAt,
    closes: [...rule.closes],
    parentOpens: rule.parentOpens,
    feedEnds: rule.feedEnds,
  };
}

/** Whether `part` is closed by `rule`. */
export function closedHere(rule: SocialRuleState | null | undefined, part: ParentalSwitch): boolean {
  return !!rule && (rule.closes as readonly string[]).includes(part);
}

/** The youngest age at which a person in `country` may make their own account at `now`. */
export function signupAgeIn(country: string | null | undefined, now: Date = new Date()): number {
  const code = ruleCountry(country);
  const rule = code ? SIGNUP_AGES.find((r) => r.country === code && inForce(r.from, now)) : undefined;
  return rule ? Math.max(rule.age, MIN_SIGNUP_AGE) : MIN_SIGNUP_AGE;
}

/**
 * The age a parent's child profile is for, up to but not including: 13, or the later age of one's own account where
 * a parent may make the profile in the years between.
 */
export function childProfileUntil(country: string | null | undefined, now: Date = new Date()): number {
  const code = ruleCountry(country);
  const rule = code ? SIGNUP_AGES.find((r) => r.country === code && inForce(r.from, now)) : undefined;
  return rule?.parentMakes ? Math.max(rule.age, MIN_SIGNUP_AGE) : MIN_SIGNUP_AGE;
}

/** Old enough for a child profile and young enough to need one where the parent is: 6 up to `until`. */
export function isChildAgeUntil(birth: BirthMonth, until: number, now: Date = new Date()): boolean {
  if (!isPlausibleBirthMonth(birth, now)) return false;
  const age = ageInYears(birth, now);
  return age >= MIN_CHILD_PROFILE_AGE && age < until;
}
