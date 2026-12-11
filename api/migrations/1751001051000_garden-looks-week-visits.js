/**
 * Garden looks, the gift flower, the first week of learning days, friends' visits and the garden's notifications
 * (@kurda/shared garden-themes.ts, garden-week.ts and garden-visits.ts; api/src/garden).
 *
 * `gardens.theme` is the look shown: the free default or one the learner owns in `garden_themes`. `learned_days` counts
 * the days a lesson woke the garden, which bring its tools one by one through the first week; a garden made before it
 * counts a whole week, so nobody loses a tool they had. `gift_at` is when the gift flower was chosen. `garden_visits`
 * holds a friend's warm word and watering for a garden, one row a friend a day, read only by the garden's owner, who last
 * read them at `seen_visits_at`; `told_on` is the owner's last day a visit was pushed to them, at most one a day, if
 * `notification_prefs.garden` allows, which is null until chosen and so follows the default for their age. Looks are
 * checked in code, as kinds are, so a new look needs no migration.
 */

export const up = (pgm) => {
  pgm.addColumns('gardens', {
    theme: { type: 'text', notNull: true, default: 'default' },
    learned_days: { type: 'smallint', notNull: true, default: 0, check: 'learned_days >= 0' },
    gift_at: { type: 'timestamptz' },
    seen_visits_at: { type: 'timestamptz' },
    told_on: { type: 'date' },
  });
  pgm.addColumns('notification_prefs', { garden: { type: 'boolean' } });
  pgm.sql(`UPDATE gardens SET learned_days = 8`);

  pgm.createTable('garden_themes', {
    user_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'gardens', onDelete: 'CASCADE' },
    theme: { type: 'text', notNull: true, primaryKey: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createTable('garden_visits', {
    owner_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'gardens', onDelete: 'CASCADE' },
    visitor_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'users', onDelete: 'CASCADE' },
    day: { type: 'date', notNull: true, primaryKey: true },
    reaction: { type: 'text' },
    watered: { type: 'boolean', notNull: true, default: false },
    /** when the friend last left a word or watered, which tells the owner what is new */
    at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.createIndex('garden_visits', ['visitor_id', 'day']);
  pgm.createIndex('garden_visits', ['owner_id', 'at']);
};

export const down = (pgm) => {
  pgm.dropTable('garden_visits');
  pgm.dropTable('garden_themes');
  pgm.dropColumns('notification_prefs', ['garden']);
  pgm.dropColumns('gardens', ['theme', 'learned_days', 'gift_at', 'seen_visits_at', 'told_on']);
};
