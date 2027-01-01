/**
 * Detective: how a case is played. A case file (`case_file` content) holds a title and introduction in the interface
 * languages, suspects, evidence cards with Kurdish reused from published lessons and stories, deduction steps that need
 * that Kurdish understood, the culprit and a solution walking back through the evidence. A round is one case: each step
 * an item, the accusation last. Understanding the cards is the game, so a card's meaning appears only once a deduction
 * proves it or a hint buys it; a hint can instead read the next written hint. A case has DETECTIVE_HINTS and no more,
 * which is their cost, since a solo case pays no XP to take from.
 */
import { isSpeakerId, type SpeakerId } from '../../lipsync/speakers.js';
import type { CaseFileContent } from '../content-check.js';
import type { ContentOrigin, GameLevel, Meanings } from '../content.js';

/** Hints one case allows, whatever they are spent on. */
export const DETECTIVE_HINTS = 3;

/** The evidence the accusation rests on: every step's, once each, in the order the steps use it. */
export function accusationEvidence(c: Pick<CaseFileContent, 'steps'>): string[] {
  return [...new Set(c.steps.flatMap((s) => s.evidence))];
}

/** Evidence no step points at: allowed as a red herring, but worth an editor's second look. */
export function unusedEvidence(c: Pick<CaseFileContent, 'steps' | 'evidence'>): string[] {
  const used = new Set(accusationEvidence(c));
  return c.evidence.map((e) => e.id).filter((id) => !used.has(id));
}

/** The character drawn as a suspect's portrait: the one the case names, else the one whose id the suspect has, else none. */
export function suspectPortrait(s: { id: string; portrait?: SpeakerId }): SpeakerId | null {
  if (s.portrait) return s.portrait;
  return isSpeakerId(s.id) ? s.id : null;
}

/**
 * The pictures an animal or a thing can be drawn as on the case board (art/suspects.ts draws each), for a suspect no
 * character plays; an animal the story gives a colour has the picture in that coat, so the board never contradicts it.
 */
export const DETECTIVE_SUSPECT_ICONS = [
  'dog',
  'black-dog',
  'cat',
  'goat',
  'white-goat',
  'sheep',
  'ram',
  'lamb',
  'donkey',
  'horse',
  'cow',
  'black-cow',
  'hen',
  'bird',
  'pigeon',
  'fish',
  'wolf',
  'bear',
  'fox',
  'deer',
  'doe',
  'gazelle',
  'snake',
  'golden-snake',
  'bees',
  'tea',
  'bread',
  'apple',
  'car',
  'taxi',
  'bus',
  'fire',
  'wind',
  'rain',
  'snow',
  'cloud',
  'fog',
  'sun',
  'moon',
  'river',
  'mountain',
  'road',
  'tree',
  'bed',
  'drum',
  'key',
  'letter',
  'book',
  'phone',
  'clock',
  'ball',
  'money',
  'medicine',
] as const;
export type DetectiveSuspectIcon = (typeof DETECTIVE_SUSPECT_ICONS)[number];

export function isDetectiveSuspectIcon(v: unknown): v is DetectiveSuspectIcon {
  return (DETECTIVE_SUSPECT_ICONS as readonly unknown[]).includes(v);
}

/**
 * Suspects whose id is the plain Kurdish word for an animal or a thing, drawn as it until the case names an icon. Words
 * that are also given names (Agir, Baran, Roj) are left out, so a person is never drawn as fire or rain.
 */
export const DETECTIVE_ICON_BY_WORD: Readonly<Record<string, DetectiveSuspectIcon>> = {
  kucik: 'dog',
  sag: 'dog',
  pisik: 'cat',
  psile: 'cat',
  bizin: 'goat',
  mih: 'sheep',
  pez: 'sheep',
  beran: 'ram',
  berx: 'lamb',
  ker: 'donkey',
  hesp: 'horse',
  celek: 'cow',
  manga: 'cow',
  mirisk: 'hen',
  kevok: 'pigeon',
  masi: 'fish',
  gur: 'wolf',
  hirc: 'bear',
  rovi: 'fox',
  rewi: 'fox',
  ask: 'deer',
  mar: 'snake',
  meshingiv: 'bees',
  cay: 'tea',
  telefon: 'phone',
  taksi: 'taxi',
  otobus: 'bus',
  ba: 'wind',
  mij: 'fog',
  reya: 'road',
  nivin: 'bed',
  govend: 'drum',
  dahol: 'drum',
};

/**
 * The picture a suspect no character plays is drawn as: the icon the case names, else the one its id's first word
 * means (`DETECTIVE_ICON_BY_WORD`), else none, and the apps draw a person with their initial.
 */
export function suspectIcon(s: { id: string; icon?: string; portrait?: SpeakerId }): DetectiveSuspectIcon | null {
  if (suspectPortrait(s)) return null;
  if (isDetectiveSuspectIcon(s.icon)) return s.icon;
  return DETECTIVE_ICON_BY_WORD[s.id.split('-')[0]!] ?? null;
}

// ---------- what travels between the server and the apps ----------

/** An answer: a step's option, or for the accusation a suspect, by its place. */
export interface DetectiveAnswer {
  choice: number;
}

/** After a wrong first try: the cards to read again, never the answer. */
export interface DetectiveHint {
  look: string[];
}

/** A deduction as the notebook keeps it. */
export interface NotebookEntry {
  step: number;
  prompt: Meanings;
  answer: Meanings;
  evidence: string[];
}

/** Once an item is done: the right answer, the cards it rests on with their meanings, and for the accusation the whole solution. */
export interface DetectiveCorrection {
  kind: 'step' | 'accuse';
  correctIndex: number;
  /** a step's deduction, for the notebook */
  entry: NotebookEntry | null;
  /** the cards it rests on, now found, with what each means */
  evidence: Array<{ id: string; meanings: Meanings }>;
  /** for the accusation: who did it, the solution and every deduction it walks back through */
  culprit: string | null;
  solution: Meanings | null;
  walk: NotebookEntry[] | null;
}

/**
 * A published line an editor can pick as evidence (GET /admin/game-content/lines), so the Kurdish is copied from where a
 * person approved it and never retyped: a conversation line, a lesson sentence or a story sentence.
 */
export interface PublishedLine {
  ku: string;
  /** what the lesson gives it to mean; story sentences have none, and the editor writes it */
  en: string | null;
  speaker: SpeakerId | null;
  /** the lesson-audio key its recording is, or would be, filed under */
  recording: string | null;
  origin: ContentOrigin;
  /** where it is from, for the picker: the conversation's or story's title */
  from: string | null;
  level: GameLevel;
}
