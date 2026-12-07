/**
 * A post's own paper, as a letter has (1751000550000_letter-paper.js).
 *
 * `library_posts.decor` is the paper, ink and face a post is written in, what
 * was drawn on it, the notes stuck to it and the stickers on its paper or its
 * pictures (shared/src/letter-paper.ts `LetterDecor`); NULL is plain, which
 * every post written before this is.
 * The app checks a decor fully before it is stored (`checkPostDecor`); the
 * check here is the backstop on its shape and size, with the same room over
 * the compact 64 KB as a letter's, since jsonb's text is wider.
 *
 * `drawing_key` is the picture of a post's drawing that waited for a person,
 * so deciding it publishes or takes down the post as a held picture does
 * (api/src/moderation/picture-release.ts, content-removal.ts).
 */
export const up = (pgm) => {
  pgm.addColumns('library_posts', {
    decor: { type: 'jsonb' },
    drawing_key: { type: 'text' },
  });
  pgm.addConstraint('library_posts', 'library_posts_decor_shape', {
    check: `decor IS NULL OR (
      jsonb_typeof(decor) = 'object'
      AND jsonb_typeof(decor->'paper') = 'object'
      AND jsonb_typeof(decor->'strokes') = 'array'
      AND jsonb_typeof(decor->'notes') = 'array'
      AND jsonb_array_length(decor->'strokes') <= 300
      AND jsonb_array_length(decor->'notes') <= 8
      AND (decor->'stickers' IS NULL OR (jsonb_typeof(decor->'stickers') = 'array' AND jsonb_array_length(decor->'stickers') <= 12))
      AND octet_length(decor::text) <= 98304)`,
  });
  pgm.createIndex('library_posts', 'drawing_key', { name: 'library_posts_drawing_key', where: 'drawing_key IS NOT NULL' });
};

export const down = (pgm) => {
  pgm.dropIndex('library_posts', 'drawing_key', { name: 'library_posts_drawing_key' });
  pgm.dropConstraint('library_posts', 'library_posts_decor_shape');
  pgm.dropColumns('library_posts', ['decor', 'drawing_key']);
};
