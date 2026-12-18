/**
 * Rules some countries set on what children and teens may use online, applied by where an account is used from (the
 * country the network edge stamps on its requests, never the flag a member picks for their profile) and the birth
 * month they gave. Two kinds: the parts of Hevalo where people reach each other close below an age (`SOCIAL_RULES`),
 * and an account of one's own starts later than at 13 (`SIGNUP_AGES`). Learning never closes. Shared so the server
 * enforces, and both apps explain, the same lines from the same day; docs/privacy/regions.md says why each is here.
 */
import { ageInYears, isPlausibleBirthMonth, MIN_CHILD_PROFILE_AGE, MIN_SIGNUP_AGE, type BirthMonth } from './age.js';
import type { ParentalSwitch } from './parental.js';

/** The parts of Hevalo where people reach each other, named as a parent's switches name them. */
export const SOCIAL_PARTS = ['chat', 'letters', 'posts', 'games', 'friends'] as const satisfies readonly ParentalSwitch[];
export type SocialPart = (typeof SOCIAL_PARTS)[number];

export interface SocialRule {
  /** ISO 3166-1 alpha-2, as the network edge names the country */
  country: string;
  /** the parts stay closed for anyone younger than this */
  opensAt: number;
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
  opensAt: number;
  closes: SocialPart[];
  parentOpens: boolean;
  feedEnds: boolean;
}

/** Where the person signed in is using Hevalo from, as /me tells the apps: the country and what it asks of them. */
export interface HereView {
  country: string | null;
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

/** Whether a rule starting on `from` (YYYY-MM-DD, UTC) is in force at `now`. */
export function inForce(from: string | null, now: Date = new Date()): boolean {
  return from === null || now.getTime() >= Date.parse(`${from}T00:00:00Z`);
}

/**
 * The social rule that applies to someone of `birth` using Hevalo from `country` at `now`, or null. Nothing for an
 * unknown birth month: such an account is asked for it before it may write anything, and it is treated as a minor's
 * meanwhile. `supervised` is a live parent link, which opens what a parent's consent opens.
 */
export function socialRuleFor(
  country: string | null | undefined,
  birth: BirthMonth | null,
  supervised: boolean,
  now: Date = new Date(),
): SocialRuleState | null {
  const code = ruleCountry(country);
  if (!code || !birth) return null;
  const rule = SOCIAL_RULES.find((r) => r.country === code);
  if (!rule || !inForce(rule.from, now) || ageInYears(birth, now) >= rule.opensAt) return null;
  if (rule.parentOpens && supervised) return null;
  return { country: rule.country, opensAt: rule.opensAt, closes: [...rule.closes], parentOpens: rule.parentOpens, feedEnds: rule.feedEnds };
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
