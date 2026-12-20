/**
 * Lets the console read one experiment's exposures, first per person, without scanning every analytics event: the
 * partial index holds only exposure rows, keyed by experiment.
 */

export const up = (pgm) => {
  pgm.sql(`
    CREATE INDEX analytics_events_experiment_exposure
        ON analytics_events ((payload->>'experiment'), user_id, received_at)
     WHERE type = 'experiment_exposure'
  `);
};

export const down = (pgm) => {
  pgm.sql(`DROP INDEX IF EXISTS analytics_events_experiment_exposure`);
};
