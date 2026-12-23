import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import {
  COUCH_DECK_DEFAULT,
  COUCH_DECK_EXCLUDE_MAX,
  COUCH_DECK_MAX,
  DIFFICULTY_LEVELS,
  GAME_DIALECTS,
  GAME_DIFFICULTIES,
  GAME_SLUG_PATTERN,
  IMPOSTOR_CATEGORY_MIN,
  IMPOSTOR_GUESS_OPTIONS,
  foldForDialect,
  impostorTooClose,
  learnGame,
  seededOrder,
  type CouchCard,
  type CouchCategory,
  type CouchDeck,
  type CouchOffer,
  type EveryDialect,
  type GameDialect,
  type GameDifficulty,
  type WordCardContent,
} from '@kurda/shared';
import { requireAuth } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { IMPOSTOR_SEEN, decoysFor } from '../mp/games/impostor.js';
import { markTableSeen, tableSeen } from '../mp/table-seen.js';
import { dailyPlayFor } from '../plus/daily-play.js';
import type { PublishedContent, TrustedSources } from './sources.js';

/**
 * Impostor on one phone passed round a room (shared/src/games/impostor/couch.ts): where it can be played, and the
 * cards for an evening.
 *
 *   GET  /games/impostor/couch?dialect=kmr|ckb   the difficulties it is offered at, each with its categories; without a
 *                                                dialect, both varieties as `{ dialects }`
 *   POST /games/impostor/couch/deck              { dialect, difficulty, category?, count?, exclude? }: cards to play with (10 a minute)
 *
 * The cards are the table game's own approved, published word cards, read through the trusted readers, so drafts never
 * reach a room. Each comes with three other words for a caught impostor's guess and, where its category has one, a
 * second word for the odd one out (the card's chosen `twin`, else another of its category). Only categories with
 * `IMPOSTOR_CATEGORY_MIN` cards at the difficulty are offered or dealt. `exclude` names words already played tonight;
 * they are dealt again only when nothing else is left. What an evening is dealt is remembered under the host's account, in
 * the online table's own record (`IMPOSTOR_SEEN`), so the next evening starts with words this family has not had.
 *
 * Deliberately told nothing about the people in the room: no names, no result. The phone holds every card, so it
 * cannot be trusted with a result, and these rounds are never paid or rated.
 */

type Card = Pick<PublishedContent<'word_card'>, 'level' | 'payload'> & { key?: string };

const MINIMUM = learnGame('impostor').minimum;
const DECKS_PER_MINUTE = 10;

// without a dialect, both varieties' offers (shared `readEveryDialect`)
const offerQuery = z.object({ dialect: z.enum(GAME_DIALECTS).optional() });
const deckBody = z.strictObject({
  dialect: z.enum(GAME_DIALECTS),
  difficulty: z.enum(GAME_DIFFICULTIES),
  category: z.string().regex(GAME_SLUG_PATTERN).nullish(),
  count: z.number().int().min(1).max(COUCH_DECK_MAX).default(COUCH_DECK_DEFAULT),
  exclude: z.array(z.string().trim().min(1).max(60)).max(COUCH_DECK_EXCLUDE_MAX).default([]),
});

const at = (pool: readonly Card[], difficulty: GameDifficulty): Card[] => pool.filter((row) => (DIFFICULTY_LEVELS[difficulty] as readonly number[]).includes(row.level));

/**
 * Where the game is offered, pure: a difficulty once its approved cards reach the minimum and at least one category can
 * be dealt, listing every category with `IMPOSTOR_CATEGORY_MIN` cards. A category's name is its cards' hint.
 */
export function couchOffer(pool: readonly Card[], dialect: GameDialect): CouchOffer {
  const difficulties: CouchOffer['difficulties'] = [];
  for (const difficulty of GAME_DIFFICULTIES) {
    const cards = at(pool, difficulty);
    if (cards.length < MINIMUM) continue;
    const bySlug = new Map<string, CouchCategory>();
    for (const { payload } of cards) {
      const known = bySlug.get(payload.category);
      if (known) known.cards++;
      else bySlug.set(payload.category, { slug: payload.category, ku: payload.hint.ku, meanings: payload.hint.meanings, cards: 1 });
    }
    const categories = [...bySlug.values()].filter((c) => c.cards >= IMPOSTOR_CATEGORY_MIN).sort((a, b) => b.cards - a.cards || a.slug.localeCompare(b.slug));
    if (categories.length > 0) difficulties.push({ difficulty, cards: cards.length, categories });
  }
  return { dialect, difficulties };
}

/**
 * The odd-one-out word, pure: the card's chosen twin if still an approved card of the variety, else the first other
 * card of its category in seed order; never one too close to the word (`impostorTooClose`).
 */
function twinFor(chosen: WordCardContent, all: readonly WordCardContent[], same: readonly WordCardContent[], dialect: GameDialect): WordCardContent | undefined {
  const key = (w: string): string => foldForDialect(w, dialect, true);
  // the odd one out is shown the card's category, so their word must be one of it too
  const chosenTwin = chosen.twin ? all.find((p) => p.category === chosen.category && key(p.word) === key(chosen.twin!)) : undefined;
  if (chosenTwin && !impostorTooClose(chosenTwin, chosen, dialect)) return chosenTwin;
  return same.find((p) => !impostorTooClose(p, chosen, dialect));
}

/**
 * An evening's cards, pure: drawn in seed order from the difficulty's approved cards in dealable categories (the
 * requested one, or any), no word twice. `seen` says when the host was last dealt a card (by key, in ms): cards never
 * dealt come first, then those dealt longest ago, and `exclude` words only once every other has been. Other options come
 * from the card's category first (`decoysFor`); the odd-one-out word only from its own category (`twinFor`).
 */
export function couchDeck(
  pool: readonly Card[],
  dialect: GameDialect,
  difficulty: GameDifficulty,
  category: string | null,
  count: number,
  seed: string,
  exclude: readonly string[] = [],
  seen: ReadonlyMap<string, number> = new Map(),
): CouchCard[] | null {
  const rows = at(pool, difficulty);
  const all = rows.map((row) => row.payload);
  if (all.length < MINIMUM) return null;
  const counts = new Map<string, number>();
  for (const p of all) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
  const dealable = (slug: string): boolean => (counts.get(slug) ?? 0) >= IMPOSTOR_CATEGORY_MIN;
  const from = all.filter((p) => dealable(p.category) && (category === null || p.category === category));
  if (from.length === 0) return null;
  const key = (w: string): string => foldForDialect(w, dialect, true);
  const played = new Set(exclude.map(key));
  const variety = pool.map((row) => row.payload);
  const dealtAt = new Map(rows.map((row) => [row.payload, row.key === undefined ? undefined : seen.get(row.key)]));
  const met = (p: WordCardContent): number => dealtAt.get(p) ?? 0;
  const drawn = seededOrder(seed, 'deck', from).sort((a, b) => met(a) - met(b));
  const cards: CouchCard[] = [];
  const dealt = new Set<string>();
  for (const chosen of [...drawn.filter((p) => !played.has(key(p.word))), ...drawn.filter((p) => played.has(key(p.word)))]) {
    if (cards.length >= count) break;
    if (dealt.has(key(chosen.word))) continue;
    const decoys = decoysFor(chosen, all, dialect, seed, `:${chosen.word}`);
    if (decoys.length < IMPOSTOR_GUESS_OPTIONS - 1) continue;
    const same = seededOrder(seed, `twin:${chosen.word}`, all.filter((p) => p.category === chosen.category && key(p.word) !== key(chosen.word)));
    const twin = twinFor(chosen, variety, same, dialect);
    dealt.add(key(chosen.word));
    cards.push({
      word: chosen.word,
      meanings: chosen.meanings,
      hint: { ku: chosen.hint.ku, meanings: chosen.hint.meanings },
      category: chosen.category,
      decoys,
      twin: twin ? { word: twin.word, meanings: twin.meanings } : null,
    });
  }
  return cards.length > 0 ? cards : null;
}

export function registerCouchRoutes(server: FastifyInstance, sources: TrustedSources): void {
  const app = zodRoutes(server);
  const offer = async (dialect: GameDialect): Promise<CouchOffer> => couchOffer(await sources.content('word_card', dialect), dialect);
  app.get('/games/impostor/couch', { schema: { querystring: offerQuery }, preHandler: requireAuth }, async (req): Promise<CouchOffer | EveryDialect<CouchOffer>> => {
    const { dialect } = req.query;
    return dialect ? offer(dialect) : { dialects: await Promise.all(GAME_DIALECTS.map(offer)) };
  });

  app.post(
    '/games/impostor/couch/deck',
    { schema: { body: deckBody }, config: { rateLimit: { max: DECKS_PER_MINUTE, windowMs: 60_000 } }, preHandler: requireAuth },
    async (req, reply): Promise<CouchDeck> => {
      const b = req.body;
      const host = [req.user!.id];
      const [pool, seen] = await Promise.all([sources.content('word_card', b.dialect), tableSeen(app.db, host, IMPOSTOR_SEEN)]);
      // a deck is an evening's rounds on one phone, and the day's round of Xapînok for the one who deals it
      const cards = await dailyPlayFor(server).aroundTable(req.user!.id, 'impostor', async () => {
        const dealt = couchDeck(pool, b.dialect, b.difficulty, b.category ?? null, b.count, randomUUID(), b.exclude, seen);
        if (!dealt) throw new AppError('GAME_UNAVAILABLE', 409, 'there are not enough approved word cards for this game now');
        return dealt;
      });
      const words = new Set(cards.map((c) => c.word));
      await markTableSeen(app.db, host, IMPOSTOR_SEEN, pool.filter((row) => words.has(row.payload.word)).map((row) => row.key));
      // the cards of a game about to be played: never kept by anything between here and the phone
      void reply.header('cache-control', 'no-store');
      return { dialect: b.dialect, cards };
    },
  );
}
