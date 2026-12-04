/**
 * The learner's own road (shared/src/road-plan.ts): the name they gave it, the title if they wrote their own, who it is
 * for and how much Kurdish they knew, kept from the moment they seal it on their first screens. It is theirs alone: no
 * one else is shown it, it is in their data export, and it is wiped when the account is closed.
 */

const list = (values) => values.map((v) => `'${v}'`).join(',');

export const up = (pgm) => {
  pgm.addColumns('users', {
    road_name: { type: 'text', check: 'char_length(road_name) BETWEEN 1 AND 30' },
    // null is the road named after them in the app's language
    road_title: { type: 'text', check: 'char_length(road_title) BETWEEN 1 AND 40' },
    road_for: { type: 'text', check: `road_for IN (${list(['family', 'partner', 'children', 'self', 'curious'])})` },
    road_level: { type: 'text', check: `road_level IN (${list(['new', 'some', 'talk'])})` },
    road_sealed_at: { type: 'timestamptz' },
  });
  // A road is whole or not there: a title only ever comes with the rest.
  pgm.addConstraint('users', 'users_road_whole', {
    check: `(road_sealed_at IS NULL) = (road_name IS NULL) AND (road_sealed_at IS NULL) = (road_for IS NULL)
            AND (road_sealed_at IS NULL) = (road_level IS NULL) AND (road_title IS NULL OR road_sealed_at IS NOT NULL)`,
  });
};

export const down = (pgm) => {
  pgm.dropConstraint('users', 'users_road_whole');
  pgm.dropColumns('users', ['road_name', 'road_title', 'road_for', 'road_level', 'road_sealed_at']);
};
