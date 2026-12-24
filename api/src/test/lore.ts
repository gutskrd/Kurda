import type pg from 'pg';
import type { GameDialect } from '@kurda/shared';

/**
 * Published proverbs and riddles for suites that only need some to be there, written straight to the table. How they are
 * written, reviewed and published is tested in lore/lore.integration.test.ts. Their slugs start with the dialect and `tag`.
 */
export async function seedLore(db: Pick<pg.Pool, 'query'>, tag: string, count: number, dialect: GameDialect = 'kmr'): Promise<void> {
  const word = dialect === 'ckb' ? 'وشەیەکی خۆش' : 'Peyveke xweş';
  for (let i = 0; i < count; i++) {
    const slug = (kind: string): string => `${dialect}-${tag}-${kind}-${i}`;
    const proverb = { slug: slug('p'), text: `${word}.`, themes: ['wisdom'], tradition: 'new', variants: [], exampleKu: `${word}.`, sources: [] };
    const riddle = {
      slug: slug('r'), difficulty: 'easy', category: 'wordplay', tradition: 'new', question: `${word}?`, hints: [`${word}.`], answer: word,
      accepted: [word], explanation: `${word}.`, sources: [],
    };
    for (const [kind, payload, en] of [
      ['proverb', proverb, { translation: 'A kind word.', meaning: 'Words can warm.', explanation: 'Said of kindness.', example: 'She said it to her son.' }],
      ['riddle', riddle, { question: 'What is it?', hints: ['It is near.'], answer: 'a word', explanation: 'It is said.' }],
    ] as const) {
      const row = await db.query<{ id: string }>(
        `INSERT INTO game_content (kind, dialect, level, payload, status, review_status) VALUES ($1, $2, 1, $3::jsonb, 'published', 'approved') RETURNING id`,
        [kind, dialect, JSON.stringify(payload)],
      );
      await db.query(`INSERT INTO game_content_translations (content_id, locale, payload) VALUES ($1, 'en', $2::jsonb)`, [row.rows[0]!.id, JSON.stringify(en)]);
    }
  }
}

export async function removeLore(db: Pick<pg.Pool, 'query'>, tag: string): Promise<void> {
  await db.query(`DELETE FROM game_content WHERE kind IN ('proverb', 'riddle') AND payload->>'slug' LIKE '%-' || $1 || '-%'`, [tag]);
}
