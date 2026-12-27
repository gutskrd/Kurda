/**
 * Voices on posts. An upload keeps how long it runs and its bars, so a card can draw it without loading it, and a
 * recording may wait for a person as a picture does.
 */
const SURFACES = ['feed', 'profile', 'post', 'profile_photo', 'group_photo', 'letter'];
const list = (values) => values.map((v) => `'${v}'`).join(',');

function surfaces(pgm, values) {
  pgm.dropConstraint('image_scans', 'image_scans_surface_check');
  pgm.addConstraint('image_scans', 'image_scans_surface_check', { check: `surface IN (${list(values)})` });
}

export const up = (pgm) => {
  pgm.addColumns('media_uploads', {
    sound_ms: { type: 'integer', check: 'sound_ms >= 0' },
    // one digit a bar, from quiet to loud
    sound_bars: { type: 'text', check: "sound_bars ~ '^[0-9]{1,100}$'" },
  });
  surfaces(pgm, [...SURFACES, 'voice']);
};

export const down = (pgm) => {
  pgm.sql(`DELETE FROM image_scans WHERE surface = 'voice'`);
  surfaces(pgm, SURFACES);
  pgm.dropColumns('media_uploads', ['sound_ms', 'sound_bars']);
};
