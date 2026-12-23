/**
 * Kevok, the cloud flight, as the solo kit plays it: a round is FLIGHT_QUESTIONS of the approved word cards of one
 * variety (shared flight/rules.ts makes it), words met longest ago first. The whole approved deck is read, not just the
 * difficulty's levels, so a question's other clouds can be the same sort of thing as its word.
 *
 * A wrong first try is told where the right cloud was at once, unlike the other games, because Kevok pays no XP and
 * the page shows the answer and asks the word again later in the round, which is what makes it stay.
 */
import type pg from 'pg';
import { z } from 'zod';
import {
  FLIGHT_MAX_OPTIONS,
  flightRight,
  flightRound,
  flightView,
  type FlightAnswer,
  type FlightCorrection,
  type FlightHint,
  type FlightQuestion,
  type FlightQuestionView,
  type FlightWord,
} from '@kurda/shared';
import { seenFor } from './seen.js';
import type { TrustedSources } from './sources.js';
import type { RoundAsk, SoloEngine, StoredItem } from './solo.js';

export const FLIGHT = 'cloud-flight' as const;

/** A question as the round keeps it, its answer included. */
export interface FlightItem extends StoredItem, FlightQuestion {}

export class FlightGame implements SoloEngine<FlightItem, FlightQuestionView, FlightAnswer, FlightHint, FlightCorrection> {
  readonly game = FLIGHT;
  readonly shared = true;
  readonly answer = z.strictObject({ choice: z.number().int().min(0).max(FLIGHT_MAX_OPTIONS - 1) });

  constructor(private readonly sources: TrustedSources) {}

  async build(ask: RoundAsk, db: Pick<pg.Pool, 'query'>): Promise<{ items: FlightItem[]; meta: Record<string, unknown> } | null> {
    const [rows, seen] = await Promise.all([this.sources.content('word_card', ask.dialect), seenFor(db, ask.userId, FLIGHT)]);
    const words: FlightWord[] = rows.map((row) => ({
      key: row.key,
      ku: row.payload.word,
      meanings: row.payload.meanings,
      level: row.level,
      kind: row.payload.category,
    }));
    // the shared round of a day asks the same words of everyone, whatever each has met
    const seenAt = ask.day === undefined ? new Map([...seen].map(([key, s]) => [key, s.lastSeenAt.getTime()])) : new Map<string, number>();
    const round = flightRound(words, ask.difficulty, ask.seed, seenAt, ask.locale);
    if (!round) return null;
    return { items: round.map((q) => ({ ...q, repeat: seen.get(q.key)?.recent === true })), meta: {} };
  }

  view(item: FlightItem): FlightQuestionView {
    return flightView(item);
  }

  grade(item: FlightItem, answer: FlightAnswer): boolean {
    return answer.choice < item.options.length && flightRight(item, answer);
  }

  hint(item: FlightItem): FlightHint {
    return { answer: item.answer };
  }

  correction(item: FlightItem): FlightCorrection {
    return { answer: item.answer };
  }

  why(): string | null {
    return null;
  }
}
