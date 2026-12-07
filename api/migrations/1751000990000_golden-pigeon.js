/**
 * Hevalo+ members' golden pigeon (shared `LETTER_BIRD_GOLD`): the bird check takes in the ninth bird, and
 * `bird_before` keeps the bird a member wore before the golden one, so it goes back on when membership ends
 * (api/src/cosmetics/royal-take-off.ts). Null when the golden bird is not on, or was the first bird chosen.
 */

export const up = (pgm) => {
  pgm.dropConstraint('letter_birds', 'letter_birds_bird_check');
  pgm.addConstraint('letter_birds', 'letter_birds_bird_check', { check: 'bird >= 0 AND bird < 9' });
  pgm.addColumn('letter_birds', { bird_before: { type: 'smallint', check: 'bird_before >= 0 AND bird_before < 8' } });
};

export const down = (pgm) => {
  pgm.dropColumn('letter_birds', 'bird_before');
  pgm.sql('UPDATE letter_birds SET bird = 0 WHERE bird >= 8');
  pgm.dropConstraint('letter_birds', 'letter_birds_bird_check');
  pgm.addConstraint('letter_birds', 'letter_birds_bird_check', { check: 'bird >= 0 AND bird < 8' });
};
