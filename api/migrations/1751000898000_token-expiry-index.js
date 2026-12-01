/**
 * The daily retention (auth/retention.ts) deletes refresh tokens and email links by expiry; these indexes let it find
 * them without reading every row. Built CONCURRENTLY, outside a transaction, so sign-ins go on during the deploy.
 */

export const up = (pgm) => {
  pgm.noTransaction();
  pgm.sql('CREATE INDEX CONCURRENTLY IF NOT EXISTS refresh_tokens_expires_at_idx ON refresh_tokens (expires_at)');
  pgm.sql('CREATE INDEX CONCURRENTLY IF NOT EXISTS email_tokens_expires_at_idx ON email_tokens (expires_at)');
};

export const down = (pgm) => {
  pgm.noTransaction();
  pgm.sql('DROP INDEX CONCURRENTLY IF EXISTS email_tokens_expires_at_idx');
  pgm.sql('DROP INDEX CONCURRENTLY IF EXISTS refresh_tokens_expires_at_idx');
};
