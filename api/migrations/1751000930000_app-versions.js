/**
 * Asking people on an old phone app to update (appversion/service.ts; @kurda/shared app-update.ts): per store, the
 * oldest version that may still be used and the newest one in the store. Empty means nothing is asked. Who changed
 * it and when is in the admin audit trail, and raising the oldest allowed is in the security log.
 */

export const up = (pgm) => {
  pgm.createTable('app_versions', {
    platform: { type: 'text', primaryKey: true, check: "platform IN ('ios', 'android')" },
    minimum: { type: 'text' },
    latest: { type: 'text' },
    updated_by: { type: 'uuid' },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.sql(`INSERT INTO app_versions (platform) VALUES ('ios'), ('android')`);
};

export const down = (pgm) => {
  pgm.dropTable('app_versions');
};
