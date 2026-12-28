/**
 * Room for what the apps now let a paper hold (shared/src/letter-paper.ts `DECOR_STROKES_MAX`, `DECOR_BYTES_MAX`;
 * shared/src/joint.ts `JOINT_SHEET`, `JOINT_ALL`): more lines and finer ones on a letter or a post, and on a page several
 * people made as much as all of them may lay there. The backstops from 1751000550000_letter-paper.js and
 * 1751000995000_post-paper.js stopped a full page of theirs from being posted at all.
 *
 * The app checks a paper fully before it is stored. The sizes leave room over the compact ones it counts, since jsonb's
 * text has a space after every number.
 */
const shape = ({ strokes, notes, stickers, bytes }) => `decor IS NULL OR (
      jsonb_typeof(decor) = 'object'
      AND jsonb_typeof(decor->'paper') = 'object'
      AND jsonb_typeof(decor->'strokes') = 'array'
      AND jsonb_typeof(decor->'notes') = 'array'
      AND jsonb_array_length(decor->'strokes') <= ${strokes}
      AND jsonb_array_length(decor->'notes') <= ${notes}
      ${stickers ? `AND (decor->'stickers' IS NULL OR (jsonb_typeof(decor->'stickers') = 'array' AND jsonb_array_length(decor->'stickers') <= ${stickers}))` : ''}
      AND octet_length(decor::text) <= ${bytes})`;

const hold = (pgm, letters, posts) => {
  for (const [table, room] of [
    ['letters', letters],
    ['library_posts', posts],
  ]) {
    pgm.dropConstraint(table, `${table}_decor_shape`);
    pgm.addConstraint(table, `${table}_decor_shape`, { check: shape(room) });
  }
};

export const up = (pgm) => hold(pgm, { strokes: 500, notes: 8, bytes: 163_840 }, { strokes: 600, notes: 16, stickers: 24, bytes: 409_600 });

export const down = (pgm) => hold(pgm, { strokes: 300, notes: 8, bytes: 98_304 }, { strokes: 300, notes: 8, stickers: 12, bytes: 98_304 });
