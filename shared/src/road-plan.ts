/**
 * The learner's own road: what they chose before Hevalo showed them anything (who they learn for, how much Kurdish they
 * know, how many lessons a day) and the name they gave it. It stays private to them; the apps draw it at the head of
 * the road and in the day's greeting. The server stores it with PUT /me/road and checks it with `parseRoadPlan`.
 */
import { normalizeKurdish } from './kurdish-text.js';
import { isRecord, stripHiddenChars } from './sanitize.js';
import { isGoalOption, type GoalOption } from './daily-goal.js';
import { BASE_LESSON_XP } from './xp.js';

/** Who the road is for, the front page's question too, so an answer given there is already chosen. */
export const ROAD_FOR = ['family', 'partner', 'children', 'self', 'curious'] as const;
export type RoadFor = (typeof ROAD_FOR)[number];

/** How much Kurdish the learner says they know; anyone past new is offered the test that skips ahead. */
export const ROAD_LEVELS = ['new', 'some', 'talk'] as const;
export type RoadLevel = (typeof ROAD_LEVELS)[number];

/** The longest name the learner gives themselves, and the longest title they give the road, in characters. */
export const ROAD_NAME_MAX = 30;
export const ROAD_TITLE_MAX = 40;

/** What the learner builds, as the apps send it. A null title is the road named after them in the app's language. */
export interface RoadPlan {
  name: string;
  title: string | null;
  for: RoadFor;
  level: RoadLevel;
  goal: GoalOption;
}

/** The road as GET /me answers it: the plan without its goal, which /me/daily-goal keeps, and when it was sealed. */
export interface RoadView {
  name: string;
  title: string | null;
  for: RoadFor;
  level: RoadLevel;
  sealedAt: string;
}

export function isRoadFor(v: unknown): v is RoadFor {
  return typeof v === 'string' && (ROAD_FOR as readonly string[]).includes(v);
}

export function isRoadLevel(v: unknown): v is RoadLevel {
  return typeof v === 'string' && (ROAD_LEVELS as readonly string[]).includes(v);
}

/**
 * A name or title as kept: one spelling of each letter, nothing hidden, spaces gathered, and nothing a page could take
 * for a link or markup. Null when nothing sensible is left or it is longer than `max`. It is shown only to its owner,
 * but every app draws it, so it is held to the same rules as a printed name.
 */
function cleanRoadText(input: unknown, max: number): string | null {
  if (typeof input !== 'string') return null;
  const text = normalizeKurdish(stripHiddenChars(input.normalize('NFC'))).replace(/\s+/g, ' ').trim();
  if (!text || [...text].length > max) return null;
  if (/[<>{}[\]\\|@#$%^*=+~`]|https?:|www\./i.test(text)) return null;
  if (!/\p{L}/u.test(text)) return null;
  return text;
}

export function roadName(input: unknown): string | null {
  return cleanRoadText(input, ROAD_NAME_MAX);
}

export function roadTitle(input: unknown): string | null {
  return cleanRoadText(input, ROAD_TITLE_MAX);
}

/** A plan as sent (by an app, or read back from a draft a browser kept), checked whole; null when any part is wrong. */
export function parseRoadPlan(v: unknown): RoadPlan | null {
  if (!isRecord(v)) return null;
  const name = roadName(v.name);
  const title = v.title == null || v.title === '' ? null : roadTitle(v.title);
  if (!name || (v.title != null && v.title !== '' && !title)) return null;
  if (!isRoadFor(v.for) || !isRoadLevel(v.level)) return null;
  if (typeof v.goal !== 'number' || !isGoalOption(v.goal)) return null;
  return { name, title, for: v.for, level: v.level, goal: v.goal };
}

/** Lessons a day that meet a goal, for saying it as lessons rather than XP: a lesson earns at least BASE_LESSON_XP. */
export function lessonsForGoal(goal: GoalOption): number {
  return Math.ceil(goal / BASE_LESSON_XP);
}

/** Whether the road should offer the test that skips what the learner already knows. */
export function offersJump(level: RoadLevel): boolean {
  return level !== 'new';
}

const TURKISH_VOWELS = 'aıoueiöü';
/** Kurdish and older Turkish spellings with a hat sound as the plain vowel for harmony. */
const HATLESS: Readonly<Record<string, string>> = { â: 'a', ê: 'e', î: 'i', û: 'u' };

/** A name with the Turkish genitive ending, set off by an apostrophe as names are: Rojda’nın, Azad’ın, Mehmet’in. */
function turkishGenitive(name: string): string {
  const letters = [...name.toLocaleLowerCase('tr')].map((ch) => HATLESS[ch] ?? ch);
  const vowels = letters.filter((ch) => TURKISH_VOWELS.includes(ch));
  const last = vowels.at(-1) ?? 'e';
  const vowel = 'aı'.includes(last) ? 'ı' : 'ei'.includes(last) ? 'i' : 'ou'.includes(last) ? 'u' : 'ü';
  const endsInVowel = TURKISH_VOWELS.includes(letters.at(-1) ?? '');
  return `${name}’${endsInVowel ? 'n' : ''}${vowel}n`;
}

/** German adds an s, but a name that already ends in an s sound takes only the apostrophe: Rojdas, Hans’. */
function germanGenitive(name: string): string {
  return /(?:[sßxz]|ce)$/i.test(name) ? `${name}’` : `${name}s`;
}

/** Dutch adds an s, with an apostrophe after a long vowel (Rojda’s) and alone after an s sound (Thomas’). */
function dutchGenitive(name: string): string {
  if (/[sxz]$/i.test(name)) return `${name}’`;
  if (/[aiouy]$/i.test(name)) return `${name}’s`;
  return `${name}s`;
}

/**
 * The road named after the learner in the app's language, the way each language says whose road it is. A locale the
 * apps do not have falls back to English.
 */
export function defaultRoadTitle(name: string, locale: string): string {
  switch (locale) {
    case 'ku':
      return `Rêya ${name}`;
    case 'ckb':
      return `ڕێگای ${name}`;
    case 'ar':
      return `طريق ${name}`;
    case 'de':
      return `${germanGenitive(name)} Weg`;
    case 'nl':
      return `${dutchGenitive(name)} weg`;
    case 'tr':
      return `${turkishGenitive(name)} yolu`;
    case 'fr':
      return /^[aeiouyàâäéèêëîïôöùûü]/i.test(name) ? `Le chemin d’${name}` : `Le chemin de ${name}`;
    case 'es':
      return `El camino de ${name}`;
    default:
      return `${name}’s road`;
  }
}

/** The title the road shows: the one the learner wrote, else the one named after them. */
export function roadTitleShown(road: Pick<RoadView, 'name' | 'title'>, locale: string): string {
  return road.title ?? defaultRoadTitle(road.name, locale);
}

/**
 * The letter pressed into the learner's seal: the first character of their name as a reader sees it (a letter with
 * its marks), in capitals where the script has them.
 */
export function roadInitial(name: string, locale: string): string {
  const text = name.trim();
  if (!text) return '';
  const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  const first = Segmenter ? ([...new Segmenter(locale, { granularity: 'grapheme' }).segment(text)][0]?.segment ?? '') : ([...text][0] ?? '');
  try {
    return first.toLocaleUpperCase(locale);
  } catch {
    return first.toUpperCase();
  }
}
