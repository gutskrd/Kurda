/**
 * Reads the messages that cross between Kevok's page and the phone around it (protocol.ts). Each side passes along only
 * what it can read here, whole and in shape; anything else is dropped, so a stray or damaged message never reaches the
 * game or the server.
 */
import { isLetterBird } from '../../letters.js';
import { GAME_DIFFICULTIES, type GameDifficulty } from '../solo.js';
import {
  FLIGHT_TEXT_KEYS,
  readFlightSaved,
  type FlightConfig,
  type FlightFinish,
  type FlightHaptic,
  type FlightOutcome,
  type FlightQuestionShown,
  type FlightReply,
  type FlightRoundShown,
  type FlightTexts,
  type FlightToHost,
  type FlightToPage,
  type FlightTrouble,
} from './protocol.js';

/** Far more than any message needs, so a runaway one is dropped unread. */
const MAX_MESSAGE = 200_000;
const MAX_TEXT = 600;
const HAPTICS: readonly FlightHaptic[] = ['tap', 'right', 'golden', 'wrong', 'goal', 'star'];
const TROUBLES: readonly FlightTrouble[] = ['offline', 'unavailable', 'expired', 'played'];

type Fields = Record<string, unknown>;

function parse(data: unknown): Fields | null {
  if (typeof data !== 'string' || data.length > MAX_MESSAGE) return null;
  try {
    const value: unknown = JSON.parse(data);
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : null;
  } catch {
    return null;
  }
}

const fields = (v: unknown): Fields | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Fields) : null);
const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const text = (v: unknown, max = MAX_TEXT): v is string => typeof v === 'string' && v.length <= max;
const difficulty = (v: unknown): v is GameDifficulty => GAME_DIFFICULTIES.includes(v as GameDifficulty);
/** Call ids count up from one for as long as the page is open. */
const callId = (v: unknown): v is number => whole(v, 1_000_000_000) && v > 0;

/** A message from the page, or null for anything else. */
export function readFlightToHost(data: unknown): FlightToHost | null {
  const m = parse(data);
  if (!m) return null;
  switch (m.type) {
    case 'ready':
    case 'exit':
      return { type: m.type };
    case 'start':
      return callId(m.id) && difficulty(m.difficulty) ? { type: 'start', id: m.id, difficulty: m.difficulty } : null;
    case 'answer':
      return callId(m.id) && whole(m.index, 99) && whole(m.choice, 9) ? { type: 'answer', id: m.id, index: m.index, choice: m.choice } : null;
    case 'finish':
      return callId(m.id) ? { type: 'finish', id: m.id } : null;
    case 'save':
      return fields(m.saved) ? { type: 'save', saved: readFlightSaved(m.saved) } : null;
    case 'haptic':
      return HAPTICS.includes(m.kind as FlightHaptic) ? { type: 'haptic', kind: m.kind as FlightHaptic } : null;
    case 'undrawn':
      return typeof m.why === 'string' ? { type: 'undrawn', why: m.why.slice(0, 300) } : null;
    default:
      return null;
  }
}

function readConfig(v: unknown): FlightConfig | null {
  const c = fields(v);
  const texts = fields(c?.texts);
  const insets = fields(c?.insets);
  if (!c || !texts || !insets) return null;
  if (!FLIGHT_TEXT_KEYS.every((key) => text(texts[key]))) return null;
  const dirs = ['ltr', 'rtl'];
  if (!text(c.locale, 12) || !dirs.includes(c.dir as string) || !dirs.includes(c.kurdishDir as string) || !text(c.dialectName, 40)) return null;
  if (!Array.isArray(c.difficulties) || c.difficulties.length > GAME_DIFFICULTIES.length || !c.difficulties.every(difficulty)) return null;
  if (!isLetterBird(c.bird) || typeof c.reduceMotion !== 'boolean' || !fields(c.saved)) return null;
  if (!whole(insets.top, 200) || !whole(insets.bottom, 200)) return null;
  return {
    texts: Object.fromEntries(FLIGHT_TEXT_KEYS.map((key) => [key, texts[key]])) as FlightTexts,
    locale: c.locale,
    dir: c.dir as FlightConfig['dir'],
    dialectName: c.dialectName,
    kurdishDir: c.kurdishDir as FlightConfig['kurdishDir'],
    difficulties: [...c.difficulties],
    bird: c.bird,
    saved: readFlightSaved(c.saved),
    reduceMotion: c.reduceMotion,
    insets: { top: insets.top, bottom: insets.bottom },
  };
}

/** A message from the phone, or null for anything else. A reply's data is read once the page knows which call it answers. */
export function readFlightToPage(data: unknown): FlightToPage | null {
  const m = parse(data);
  if (!m) return null;
  if (m.type === 'config') {
    const config = readConfig(m.config);
    return config ? { type: 'config', config } : null;
  }
  if (m.type === 'reply' && callId(m.id)) {
    const reply = fields(m.reply);
    if (reply?.ok === true && 'data' in reply) return { type: 'reply', id: m.id, reply: { ok: true, data: reply.data } };
    if (reply?.ok === false && TROUBLES.includes(reply.trouble as FlightTrouble)) return { type: 'reply', id: m.id, reply: { ok: false, trouble: reply.trouble as FlightTrouble } };
  }
  return null;
}

function readQuestion(v: unknown): FlightQuestionShown | null {
  const q = fields(v);
  if (!q || !text(q.prompt) || typeof q.promptKurdish !== 'boolean' || typeof q.optionsKurdish !== 'boolean' || typeof q.golden !== 'boolean') return null;
  if (q.ask !== 'meaning' && q.ask !== 'word') return null;
  if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 10 || !q.options.every((o) => text(o))) return null;
  return { prompt: q.prompt, promptKurdish: q.promptKurdish, options: [...q.options], optionsKurdish: q.optionsKurdish, golden: q.golden, ask: q.ask };
}

function readRound(v: unknown): FlightRoundShown | null {
  const questions = fields(v)?.questions;
  if (!Array.isArray(questions) || questions.length === 0 || questions.length > 100) return null;
  const read = questions.map(readQuestion);
  return read.every((q): q is FlightQuestionShown => q !== null) ? { questions: read } : null;
}

function readOutcome(v: unknown): FlightOutcome | null {
  const o = fields(v);
  if (!o || typeof o.correct !== 'boolean' || typeof o.firstTry !== 'boolean' || typeof o.done !== 'boolean' || !whole(o.answer, 9)) return null;
  return { correct: o.correct, firstTry: o.firstTry, done: o.done, answer: o.answer };
}

function readFinish(v: unknown): FlightFinish | null {
  const f = fields(v);
  if (!f || typeof f.counted !== 'boolean' || !whole(f.firstTry, 100) || !whole(f.needed, 100)) return null;
  const streak = f.streak === null ? null : whole(f.streak, 100_000) ? f.streak : undefined;
  return streak === undefined ? null : { counted: f.counted, streak, firstTry: f.firstTry, needed: f.needed };
}

/** Which call a reply answers decides the shape its data must have. */
export type FlightCallKind = 'start' | 'answer' | 'finish';

type ReplyData = { start: FlightRoundShown; answer: FlightOutcome; finish: FlightFinish };
const READERS: { [K in FlightCallKind]: (v: unknown) => ReplyData[K] | null } = { start: readRound, answer: readOutcome, finish: readFinish };

/** A reply's data in the shape its call expects; data out of shape reads as no connection, as the page can do nothing with it. */
export function readFlightReply<K extends FlightCallKind>(kind: K, reply: FlightReply<unknown>): FlightReply<ReplyData[K]> {
  if (!reply.ok) return reply;
  const data = READERS[kind](reply.data);
  return data ? { ok: true, data } : { ok: false, trouble: 'offline' };
}
