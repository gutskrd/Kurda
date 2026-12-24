/**
 * The card on a day: what someone finished or grew (shared/src/roj.ts `RojCard`). The app says which lesson or chapter
 * it means and the server writes the card from its own records, so a card is never of something that is not so, and
 * holds no score, rank or place to be compared by.
 */
import type pg from 'pg';
import { ROJ_ROAD_TITLE, type GardenGlimpse, type NewRojCard, type RojCard } from '@kurda/shared';
import { roadDone } from '../certificates/service.js';
import { chapterDoneSql, chapterNumberSql, placeDoneSql } from '../content/finished.js';
import { invalidRoj } from './access.js';

/** Where a learner's garden is read; null before their first lesson made one. */
export type GardenLook = (userId: string) => Promise<GardenGlimpse | null>;

/** The card `ask` names, or 422 INVALID_ROJ when the learner has not finished it or has no garden yet. */
export async function makeRojCard(db: Pick<pg.Pool, 'query'>, userId: string, ask: NewRojCard, garden: GardenLook): Promise<RojCard> {
  if (ask.of === 'garden') {
    const seen = await garden(userId);
    if (!seen) throw invalidRoj('card');
    return { of: 'garden', unit: 0, title: null, garden: seen };
  }
  if (ask.of === 'road') {
    if (!(await roadDone(db, userId))) throw invalidRoj('card');
    return { of: 'road', unit: 0, title: ROJ_ROAD_TITLE, garden: null };
  }
  if (!ask.id) throw invalidRoj('card');
  const found = await db.query<{ title: string; number: number }>(
    ask.of === 'lesson'
      ? `SELECT l.title_ku AS title, ${chapterNumberSql('u')} AS number
           FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id
          WHERE l.id = $2::uuid AND ${placeDoneSql('l', '$1::uuid')}`
      : `SELECT u.title_ku AS title, ${chapterNumberSql('u')} AS number
           FROM units u WHERE u.id = $2::uuid AND ${chapterDoneSql('u.id', '$1::uuid')}`,
    [userId, ask.id],
  );
  const it = found.rows[0];
  if (!it) throw invalidRoj('card');
  return { of: ask.of, unit: it.number - 1, title: it.title, garden: null };
}
