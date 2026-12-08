/**
 * The typing race's built-in texts (game/race-texts-seed.ts), drawn from the stories, lessons, proverbs and riddles.
 *
 * `source_key` names where a built-in text came from ("story:kmr-qelema:kmr:2:1"), so a later import finds it again;
 * texts an admin writes have none. `curated_at` marks a text an admin has saved or switched off, which an import then
 * leaves as the admin left it.
 */
export const up = (pgm) => {
  pgm.addColumns('race_texts', {
    source_key: { type: 'text' },
    curated_at: { type: 'timestamptz' },
  });
  pgm.createIndex('race_texts', ['source_key'], { unique: true, where: 'source_key IS NOT NULL' });
};

// the index goes with its column
export const down = (pgm) => {
  pgm.dropColumns('race_texts', ['source_key', 'curated_at']);
};
