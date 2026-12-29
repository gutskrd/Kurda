/**
 * A voice message can be sent: a message of its own kind in a direct chat or a group. The row says how long it runs and how it is
 * drawn, so a chat is read without touching its file, which is a private upload named by `voice_key`.
 *
 * The file goes with its message: whatever takes a message back or deletes it (unsending, clearing a chat, a closed account)
 * hands the file to the sweep of unused uploads, unless a report keeps it as evidence.
 */

/** The chat tables, whose `kind` check names the kinds and the games a game card may be for. */
const MESSAGES = ['dm_messages', 'group_messages'];

/** The games a chat table's game card may name now: the list inside its `kind = 'game'` branch. */
async function cardGames(pgm, table) {
  const res = await pgm.db.query(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = to_regclass($1) AND conname = $2`, [table, `${table}_kind_check`]);
  const inside = res.rows[0]?.def.match(/game\s*=\s*ANY\s*\(\s*\(?ARRAY\[([^\]]*)\]/i);
  if (!inside) throw new Error(`cannot read the games in ${table}_kind_check`);
  return [...inside[1].matchAll(/'([a-z][a-z0-9-]*)'/g)].map((m) => `'${m[1]}'`).join(', ');
}

async function rebuildCheck(pgm, table, voices) {
  const games = await cardGames(pgm, table);
  await pgm.db.query(`ALTER TABLE ${table} DROP CONSTRAINT ${table}_kind_check`);
  await pgm.db.query(
    `ALTER TABLE ${table} ADD CONSTRAINT ${table}_kind_check CHECK (
       (kind = 'text' AND body IS NOT NULL)
       OR (kind = 'gift' AND gift_batch_id IS NOT NULL)
       OR (kind = 'game' AND game IN (${games}) AND game_lobby_id IS NOT NULL)
       OR (kind = 'thanks' AND gift_batch_id IS NOT NULL AND body IS NOT NULL)
       OR (kind = 'sticker' AND sticker IS NOT NULL)
       ${voices ? `OR (kind = 'voice' AND voice_key IS NOT NULL AND voice_ms IS NOT NULL)` : ''}
     ) NOT VALID`,
  );
}

export const up = async (pgm) => {
  await pgm.db.query(`
    CREATE FUNCTION release_voice_file() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      UPDATE media_uploads SET confirmed_at = NULL, created_at = now() - interval '2 days'
       WHERE key = OLD.voice_key AND kind = 'chat-voice' AND NOT preserve_evidence;
      RETURN NULL;
    END $$`);
  for (const table of MESSAGES) {
    await pgm.db.query(
      `ALTER TABLE ${table} ADD COLUMN voice_key text CHECK (char_length(voice_key) <= 80), ADD COLUMN voice_ms integer CHECK (voice_ms > 0), ADD COLUMN voice_bars text CHECK (voice_bars ~ '^[0-9]{0,60}$')`,
    );
    await rebuildCheck(pgm, table, true);
    // one message for one recording, so a send repeated after a lost answer finds the message it already made
    await pgm.db.query(`CREATE UNIQUE INDEX ${table}_voice_key ON ${table} (voice_key) WHERE voice_key IS NOT NULL`);
    await pgm.db.query(
      `CREATE TRIGGER ${table}_voice_taken_back AFTER UPDATE OF deleted_at ON ${table} FOR EACH ROW
         WHEN (OLD.voice_key IS NOT NULL AND OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION release_voice_file()`,
    );
    await pgm.db.query(`CREATE TRIGGER ${table}_voice_deleted AFTER DELETE ON ${table} FOR EACH ROW WHEN (OLD.voice_key IS NOT NULL) EXECUTE FUNCTION release_voice_file()`);
  }
  // the sweep reads only the ones past their days
  await pgm.db.query(`CREATE INDEX media_uploads_chat_voice ON media_uploads (confirmed_at) WHERE kind = 'chat-voice'`);
};

export const down = async (pgm) => {
  await pgm.db.query(`DROP INDEX media_uploads_chat_voice`);
  for (const table of MESSAGES) {
    await pgm.db.query(`DROP TRIGGER ${table}_voice_deleted ON ${table}`);
    await pgm.db.query(`DROP TRIGGER ${table}_voice_taken_back ON ${table}`);
    // a voice message keeps its place in the chat as a word saying it was one, and its file goes
    await pgm.db.query(
      `UPDATE media_uploads u SET confirmed_at = NULL, created_at = now() - interval '2 days' FROM ${table} m WHERE m.voice_key = u.key AND NOT u.preserve_evidence`,
    );
    await pgm.db.query(`UPDATE ${table} SET kind = 'text', body = COALESCE(body, 'Voice message') WHERE kind = 'voice'`);
    await rebuildCheck(pgm, table, false);
    await pgm.db.query(`ALTER TABLE ${table} DROP COLUMN voice_key, DROP COLUMN voice_ms, DROP COLUMN voice_bars`);
  }
  await pgm.db.query(`DROP FUNCTION release_voice_file()`);
};
