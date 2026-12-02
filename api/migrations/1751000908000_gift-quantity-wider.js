/**
 * Between two adults a send may now give up to 999 of one gift (shared MAX_GIFT_QUANTITY), so a gift row may hold that
 * many. The new bound is added unchecked and then checked against the rows already there, which all fit the old one.
 */

export const up = (pgm) => {
  pgm.dropConstraint('gifts', 'gifts_quantity_range');
  pgm.sql(`ALTER TABLE gifts ADD CONSTRAINT gifts_quantity_range CHECK (quantity BETWEEN 1 AND 999) NOT VALID`);
  pgm.sql(`ALTER TABLE gifts VALIDATE CONSTRAINT gifts_quantity_range`);
};

export const down = (pgm) => {
  pgm.sql(`UPDATE gifts SET quantity = 100 WHERE quantity > 100`);
  pgm.dropConstraint('gifts', 'gifts_quantity_range');
  pgm.addConstraint('gifts', 'gifts_quantity_range', { check: 'quantity BETWEEN 1 AND 100' });
};
