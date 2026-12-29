/**
 * When Hevalo's logo wears each of its other faces (shared/src/logo-days.ts, api/src/logodays): its days every year as
 * MM-DD, whether it is worn on them, the days it is shown by hand, and the member of staff who tries it on their own phone.
 * The seasonal ones and those for a moment start switched off, for a person to choose their days.
 */

export const up = (pgm) => {
  pgm.createTable('logo_days', {
    mood: { type: 'text', primaryKey: true },
    starts: { type: 'text' },
    ends: { type: 'text' },
    active: { type: 'boolean', notNull: true, default: false },
    shown_from: { type: 'date' },
    shown_until: { type: 'date' },
    tried_by: { type: 'uuid' },
    tried_until: { type: 'timestamptz' },
    updated_by: { type: 'uuid' },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('logo_days', 'logo_days_both_ends', { check: '(starts IS NULL) = (ends IS NULL) AND (shown_from IS NULL) = (shown_until IS NULL)' });
  pgm.addConstraint('logo_days', 'logo_days_worn_on_days', { check: 'NOT active OR starts IS NOT NULL' });
  pgm.sql(`INSERT INTO logo_days (mood, starts, ends, active) VALUES
    ('newroz', '03-20', '03-21', true), ('yelda', '12-20', '12-21', true), ('ziman', '05-15', '05-15', true), ('ala', '12-17', '12-17', true),
    ('behar', '04-10', '04-16', false), ('berf', '12-01', '12-07', false), ('xew', NULL, NULL, false), ('sev', NULL, NULL, false)`);
};

export const down = (pgm) => {
  pgm.dropTable('logo_days');
};
