/**
 * A sticker can be sent: as a message of its own kind in a direct chat or a group, and as a comment on a post. The column
 * holds the sticker's name (shared letter-paper.ts `StickerKind`), never a picture.
 */

/** The chat tables, whose `kind` check names the kinds and the games a game card may be for. */
const MESSAGES = ['dm_messages', 'group_messages'];
const COMMENTS = { library_comments: 'body IS NOT NULL OR audio_media_id IS NOT NULL', image_comments: 'body IS NOT NULL' };

/** The games a chat table's game card may name now: the list inside its `kind = 'game'` branch. */
async function cardGames(pgm, table) {
  const res = await pgm.db.query(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = to_regclass($1) AND conname = $2`, [table, `${table}_kind_check`]);
  const inside = res.rows[0]?.def.match(/game\s*=\s*ANY\s*\(\s*\(?ARRAY\[([^\]]*)\]/i);
  if (!inside) throw new Error(`cannot read the games in ${table}_kind_check`);
  return [...inside[1].matchAll(/'([a-z][a-z0-9-]*)'/g)].map((m) => `'${m[1]}'`).join(', ');
}

async function rebuildCheck(pgm, table, stickers) {
  const games = await cardGames(pgm, table);
  await pgm.db.query(`ALTER TABLE ${table} DROP CONSTRAINT ${table}_kind_check`);
  await pgm.db.query(
    `ALTER TABLE ${table} ADD CONSTRAINT ${table}_kind_check CHECK (
       (kind = 'text' AND body IS NOT NULL)
       OR (kind = 'gift' AND gift_batch_id IS NOT NULL)
       OR (kind = 'game' AND game IN (${games}) AND game_lobby_id IS NOT NULL)
       OR (kind = 'thanks' AND gift_batch_id IS NOT NULL AND body IS NOT NULL)
       ${stickers ? `OR (kind = 'sticker' AND sticker IS NOT NULL)` : ''}
     ) NOT VALID`,
  );
}

const contentCheck = async (pgm, table, content) => {
  await pgm.db.query(`ALTER TABLE ${table} DROP CONSTRAINT ${table}_has_content`);
  await pgm.db.query(`ALTER TABLE ${table} ADD CONSTRAINT ${table}_has_content CHECK (status = 'removed' OR ${content})`);
};

const NAME = `text CHECK (char_length(sticker) BETWEEN 1 AND 40)`;

export const up = async (pgm) => {
  for (const table of MESSAGES) {
    await pgm.db.query(`ALTER TABLE ${table} ADD COLUMN sticker ${NAME}`);
    await rebuildCheck(pgm, table, true);
  }
  for (const [table, content] of Object.entries(COMMENTS)) {
    await pgm.db.query(`ALTER TABLE ${table} ADD COLUMN sticker ${NAME}`);
    await contentCheck(pgm, table, `${content} OR sticker IS NOT NULL`);
  }
};

export const down = async (pgm) => {
  for (const table of MESSAGES) {
    // a sticker keeps its place in the chat as a word saying it was one
    await pgm.db.query(`UPDATE ${table} SET kind = 'text', body = COALESCE(body, 'Sticker') WHERE kind = 'sticker'`);
    await rebuildCheck(pgm, table, false);
    await pgm.db.query(`ALTER TABLE ${table} DROP COLUMN sticker`);
  }
  for (const [table, content] of Object.entries(COMMENTS)) {
    await pgm.db.query(`UPDATE ${table} SET body = 'Sticker' WHERE sticker IS NOT NULL AND body IS NULL AND status <> 'removed'`);
    await contentCheck(pgm, table, content);
    await pgm.db.query(`ALTER TABLE ${table} DROP COLUMN sticker`);
  }
};
