/**
 * Detective: a round is one case, solved from Kurdish evidence.
 *
 * Cases are published `case_file` rows (reviewer-approved, one variety): suspects, evidence cards whose Kurdish was
 * picked from published lessons and stories in the admin, deduction steps, the culprit and a solution walking back
 * through the evidence. A round takes one case at the chosen difficulty's levels; its items are the deduction steps and,
 * last, the accusation (shared detective/rules.ts), with suspects in a per-round order so a case's listing order reveals
 * nothing.
 *
 * Written cases a player has not solved take turns with cases made on the spot (games/case-maker.ts), and once every
 * written one is solved the made ones carry on, so a case never has to be repeated.
 *
 * The board (case, suspects, cards) is sent with the round, but a card's meaning stays server-side until found: by a
 * deduction it proves (the correction brings meanings and the notebook keeps them) or by spending a hint. A hint can
 * instead read the case's next written hint. A case has DETECTIVE_HINTS hints and no more; their running out is the
 * cost, since solo cases pay no XP to deduct from. Overheard remarks play in their recorded voice (games/spoken.ts).
 *
 * Hints do not come back for an abandoned round: a case left unfinished (replaced or expired) keeps what its hints
 * showed, and the next round of it within GAME_REPEAT_XP_DAYS starts with them spent (`carriedHints`), so hints cannot
 * be farmed by dropping and replaying.
 *
 * A wrong first try is told which cards to reread, never the answer; once done, the right answer and its cards with
 * their meanings, and for the accusation the culprit and solution through every deduction.
 */
import type pg from 'pg';
import { z } from 'zod';
import {
  DAY_MS,
  DETECTIVE_HINTS,
  DIFFICULTY_LEVELS,
  GAME_REPEAT_XP_DAYS,
  accusationEvidence,
  suspectIcon,
  suspectPortrait,
  type CaseFileContent,
  type DetectiveAnswer,
  type DetectiveBoardView,
  type DetectiveCorrection,
  type DetectiveHint,
  type DetectiveItemView,
  type GameLevel,
  type Meanings,
  type NotebookEntry,
  type SoloItemState,
} from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { lastMadeAt, madeKey, madeOfDay, makeCase, nextMade } from './case-maker.js';
import { drawFor, type Draw } from './draw.js';
import { ofDay, seenFor, type SeenItem } from './seen.js';
import { spokenAudio, spokenKeys } from './spoken.js';
import type { PublishedContent, TrustedSources } from './sources.js';
import type { RoundAsk, SoloEngine, StoredItem } from './solo.js';

export const DETECTIVE = 'detective' as const;

/** A card's id and what it means, once found. */
interface Found {
  id: string;
  meanings: Meanings;
}

export type CaseItem = StepItem | AccuseItem;

/** A deduction step as the round keeps it, answer and all. */
export interface StepItem extends StoredItem {
  kind: 'step';
  step: number;
  prompt: Meanings;
  options: Meanings[];
  /** the options as shown, by their place: each one's place in `options` */
  shown: number[];
  correctIndex: number;
  evidence: Found[];
}

/** The accusation as the round keeps it: the solution, and every deduction it walks back through. */
export interface AccuseItem extends StoredItem {
  kind: 'accuse';
  suspects: string[];
  /** the suspects as shown, by their place: each one's place in `suspects` (absent in a round made before they were shuffled) */
  shown?: number[];
  culprit: string;
  solution: Meanings;
  walk: NotebookEntry[];
  evidence: Found[];
}

/** What a round of a case decided, kept with it: the board as dealt and the hints spent. */
interface CaseMeta {
  caseId: string;
  board: Omit<DetectiveBoardView, 'hintsLeft' | 'hintsUsed' | 'hints' | 'moreHints' | 'notebook'> & { written: Meanings[] };
  spent: { used: number; read: number; translated: string[] };
}

const answerSchema: z.ZodType<DetectiveAnswer> = z.object({ choice: z.number().int().min(0).max(5) });
const hintAsk = z.object({ evidence: z.string().regex(/^[a-z0-9-]{2,40}$/).optional() }).strict();

function metaOf(meta: Record<string, unknown>): CaseMeta | null {
  const m = meta as Partial<CaseMeta>;
  return m.board && m.spent ? (m as CaseMeta) : null;
}

/**
 * The hints spent on this case in the learner's last round of it, within the repeat window, when that round was not
 * played out: the next round starts with them. A round left unfinished (abandoned or expired) keeps its hints spent, as
 * does one finished without counting; otherwise finishing a round empty would restore all hints for a replay. Nothing
 * when the last round was finished and counted: the case was solved, and the next round starts fresh.
 */
export async function carriedHints(db: Pick<pg.Pool, 'query'>, userId: string, dialect: string, caseId: string): Promise<CaseMeta['spent'] | null> {
  const res = await db.query<{ spent: CaseMeta['spent'] | null; paid: boolean }>(
    `SELECT meta->'spent' AS spent, (finished_at IS NOT NULL AND learning_counted IS TRUE) AS paid FROM game_sessions
      WHERE user_id = $1 AND game = $2 AND dialect = $3 AND meta->>'caseId' = $4
        AND created_at > now() - make_interval(days => $5)
      ORDER BY created_at DESC LIMIT 1`,
    [userId, DETECTIVE, dialect, caseId, GAME_REPEAT_XP_DAYS],
  );
  const last = res.rows[0];
  if (!last || last.paid || !last.spent || typeof last.spent.used !== 'number') return null;
  return {
    used: Math.min(DETECTIVE_HINTS, Math.max(0, last.spent.used)),
    read: Math.max(0, Number(last.spent.read) || 0),
    translated: Array.isArray(last.spent.translated) ? last.spent.translated.filter((t): t is string => typeof t === 'string') : [],
  };
}

/** The case a round is played on: a written one, or one made for it. */
interface Dealt {
  id: string;
  key: string;
  level: GameLevel;
  content: CaseFileContent;
  /** cards the accusation's correction shows beside those the steps used: a made case's proof */
  proof: string[];
}

/** A written case solved this long ago may be dealt again: by then it reads as new. */
const REREAD_MS = 90 * 24 * 3600 * 1000;

const writtenCase = (row: PublishedContent<'case_file'>): Dealt => ({ id: row.id, key: row.key, level: row.level as GameLevel, content: row.payload, proof: [] });

/** A day's shared case: a made one, and in between the written ones, spaced so that none comes back within REREAD_MS. */
function dayCase(ask: RoundAsk, written: ReadonlyArray<PublishedContent<'case_file'>>, day: number): Dealt {
  const every = Math.max(2, Math.ceil(REREAD_MS / DAY_MS / Math.max(1, written.length)));
  if (written.length > 0 && day % every === 0) return writtenCase(ofDay(written, day / every, 1, `case:${ask.dialect}:${ask.difficulty}`)[0]!);
  return madeCase(ask, madeOfDay(ask.difficulty, day), drawFor(`${ask.seed}:made`));
}

/**
 * A written case not yet met, taking turns with made ones; a made one once every written case has been met. A case is
 * met when its accusation was.
 */
export function dealCase(ask: RoundAsk, written: ReadonlyArray<PublishedContent<'case_file'>>, seen: ReadonlyMap<string, SeenItem>, now = Date.now()): Dealt {
  if (ask.day !== undefined) return dayCase(ask, written, ask.day);
  const metAt = (row: PublishedContent<'case_file'>): number => seen.get(`${row.key}:accuse`)?.lastSeenAt.getTime() ?? 0;
  const unmet = written.filter((row) => now - metAt(row) > REREAD_MS);
  const lastWritten = Math.max(0, ...written.map(metAt));
  if (unmet.length > 0 && lastMadeAt(ask.difficulty, seen) >= lastWritten) {
    return writtenCase(drawFor(`${ask.seed}:case`).shuffle(unmet).sort((a, b) => metAt(a) - metAt(b))[0]!);
  }
  const draw = drawFor(`${ask.seed}:made`);
  return madeCase(ask, nextMade(ask.difficulty, seen, draw), draw);
}

function madeCase(ask: RoundAsk, { kind, incident }: ReturnType<typeof nextMade>, draw: Draw): Dealt {
  const made = makeCase(ask.dialect, kind, incident, draw);
  const key = madeKey(kind, incident);
  return { id: `${key}:${draw.below(2 ** 31).toString(36)}`, key, level: made.level, content: made.content, proof: made.proof };
}

/** A step's deduction, as the notebook keeps it. */
function entryOf(item: StepItem): NotebookEntry {
  return { step: item.step, prompt: item.prompt, answer: item.options[item.correctIndex]!, evidence: item.evidence.map((e) => e.id) };
}

export class DetectiveGame implements SoloEngine<CaseItem, DetectiveItemView, DetectiveAnswer, DetectiveHint, DetectiveCorrection> {
  readonly game = DETECTIVE;
  readonly shared = true;
  readonly answer = answerSchema;
  readonly hintAsk = hintAsk;

  constructor(private readonly sources: TrustedSources) {}

  async build(ask: RoundAsk, db: Pick<pg.Pool, 'query'>): Promise<{ items: CaseItem[]; meta: Record<string, unknown> }> {
    const levels: readonly number[] = DIFFICULTY_LEVELS[ask.difficulty];
    const [rows, seen] = await Promise.all([this.sources.content('case_file', ask.dialect), seenFor(db, ask.userId, DETECTIVE)]);
    const row = dealCase(
      ask,
      rows.filter((r) => levels.includes(r.level)),
      seen,
    );
    const c = row.content;
    const [audio, carried] = await Promise.all([
      spokenAudio(
        db,
        c.evidence.map((e) => ({ keys: spokenKeys(e.recording, e.ku), text: e.ku, speaker: e.speaker ?? null })),
      ),
      carriedHints(db, ask.userId, ask.dialect, row.id),
    ]);
    const meanings = new Map(c.evidence.map((e) => [e.id, e.meanings]));
    const found = (ids: readonly string[]): Found[] => ids.map((id) => ({ id, meanings: meanings.get(id)! }));

    const steps = c.steps.map((s, step): StepItem => {
      const key = `${row.key}:step:${step}`;
      return {
        key,
        level: row.level,
        repeat: seen.get(key)?.recent === true,
        kind: 'step',
        step,
        prompt: s.prompt,
        options: s.options,
        shown: drawFor(`${ask.seed}:${step}:options`).shuffle(s.options.map((_, i) => i)),
        correctIndex: s.correctIndex,
        evidence: found(s.evidence),
      };
    });
    const accuse: AccuseItem = {
      key: `${row.key}:accuse`,
      level: row.level,
      repeat: seen.get(`${row.key}:accuse`)?.recent === true,
      kind: 'accuse',
      suspects: c.suspects.map((s) => s.id),
      // a case is written with its culprit anywhere, often first: the accusation is drawn in an order of its own
      shown: drawFor(`${ask.seed}:suspects`).shuffle(c.suspects.map((_, i) => i)),
      culprit: c.culprit,
      solution: c.solution,
      walk: steps.map(entryOf),
      evidence: found([...new Set([...accusationEvidence(c), ...row.proof])]),
    };
    const meta: CaseMeta = {
      caseId: row.id,
      board: {
        title: c.title,
        intro: c.intro,
        suspects: c.suspects.map((s) => ({ id: s.id, name: s.name, about: s.about, portrait: suspectPortrait(s), icon: suspectIcon(s) })),
        evidence: c.evidence.map((e, i) => ({
          id: e.id,
          kind: e.kind,
          ku: e.ku,
          meanings: e.meanings,
          speaker: e.speaker ?? null,
          from: e.from ?? null,
          audio: audio[i] ?? null,
        })),
        steps: c.steps.length,
        level: row.level,
        written: c.hints,
      },
      // what a round of this case given up showed with its hints, already spent here
      spent: carried
        ? { used: carried.used, read: Math.min(carried.read, c.hints.length), translated: carried.translated.filter((id) => c.evidence.some((e) => e.id === id)) }
        : { used: 0, read: 0, translated: [] },
    };
    return { items: [...steps, accuse], meta: meta as unknown as Record<string, unknown> };
  }

  /** The cards whose meaning the player has: those of every item done, and those a hint translated. */
  private known(items: readonly CaseItem[], states: readonly SoloItemState[], spent: CaseMeta['spent']): Set<string> {
    const out = new Set(spent.translated);
    items.forEach((item, i) => {
      if (states[i]?.done) for (const e of item.evidence) out.add(e.id);
    });
    return out;
  }

  board(items: CaseItem[], raw: Record<string, unknown>, states: SoloItemState[]): DetectiveBoardView | null {
    const meta = metaOf(raw);
    if (!meta) return null;
    const { written, ...board } = meta.board;
    const known = this.known(items, states, meta.spent);
    return {
      ...board,
      evidence: board.evidence.map((e) => ({ ...e, meanings: known.has(e.id) ? e.meanings : null })),
      hintsLeft: Math.max(0, DETECTIVE_HINTS - meta.spent.used),
      hintsUsed: meta.spent.used,
      hints: written.slice(0, meta.spent.read),
      moreHints: meta.spent.read < written.length,
      notebook: items.flatMap((item, i) => (item.kind === 'step' && states[i]?.done ? [entryOf(item)] : [])),
    };
  }

  spendHint(round: { items: CaseItem[]; meta: Record<string, unknown>; states: SoloItemState[] }, raw: unknown): Record<string, unknown> {
    const meta = metaOf(round.meta);
    if (!meta) throw new AppError('NO_HINTS', 409, 'this round has no hints to spend');
    const ask = raw as z.infer<typeof hintAsk>;
    const spent = { ...meta.spent, translated: [...meta.spent.translated] };
    if (spent.used >= DETECTIVE_HINTS) throw new AppError('NO_HINTS_LEFT', 409, 'every hint of this case is spent');
    if (ask.evidence !== undefined) {
      if (!meta.board.evidence.some((e) => e.id === ask.evidence)) throw new AppError('BAD_REQUEST', 400, 'no such card on this board');
      if (this.known(round.items, round.states, spent).has(ask.evidence)) throw new AppError('ALREADY_FOUND', 409, 'what this card means is already found');
      spent.translated.push(ask.evidence);
    } else {
      if (spent.read >= meta.board.written.length) throw new AppError('NO_HINTS_LEFT', 409, 'no written hint is left: spend it on a card instead');
      spent.read++;
    }
    spent.used++;
    return { ...meta, spent } as unknown as Record<string, unknown>;
  }

  /** A case is solved when the right one is accused, whatever its steps took. */
  won(states: readonly SoloItemState[]): boolean {
    return states.at(-1)?.correct === true;
  }

  /** The accusation's suspects in the order they are shown: as drawn, or as written for a round made before the draw. */
  private static shownSuspects(item: AccuseItem): string[] {
    const shown = item.shown?.length === item.suspects.length ? item.shown : item.suspects.map((_, i) => i);
    return shown.map((i) => item.suspects[i]!);
  }

  view(item: CaseItem, index: number): DetectiveItemView {
    if (item.kind === 'accuse') return { index, kind: 'accuse', suspects: DetectiveGame.shownSuspects(item) };
    return { index, kind: 'step', prompt: item.prompt, options: item.shown.map((i) => item.options[i]!) };
  }

  grade(item: CaseItem, answer: DetectiveAnswer): boolean {
    if (item.kind === 'accuse') return DetectiveGame.shownSuspects(item)[answer.choice] === item.culprit;
    return item.shown[answer.choice] === item.correctIndex;
  }

  hint(item: CaseItem): DetectiveHint {
    return { look: item.evidence.map((e) => e.id) };
  }

  correction(item: CaseItem): DetectiveCorrection {
    if (item.kind === 'accuse') {
      return {
        kind: 'accuse',
        correctIndex: DetectiveGame.shownSuspects(item).indexOf(item.culprit),
        entry: null,
        evidence: item.evidence,
        culprit: item.culprit,
        solution: item.solution,
        walk: item.walk,
      };
    }
    return {
      kind: 'step',
      correctIndex: item.shown.indexOf(item.correctIndex),
      entry: entryOf(item),
      evidence: item.evidence,
      culprit: null,
      solution: null,
      walk: null,
    };
  }

  why(item: CaseItem): string {
    return item.kind;
  }
}

