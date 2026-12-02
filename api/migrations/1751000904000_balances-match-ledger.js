/**
 * Every balance equals the sum of its ledger, held by the database at each commit as well as by WalletService, which
 * writes both in one statement. The database refused a balance below zero or past its ceiling, but a balance moved
 * without a ledger row (a hand edit, a script, a feature that wrote the table itself) was found by the daily reconcile
 * at best, a day later. A deferred constraint trigger on both tables now checks, at commit, each person and currency the
 * transaction wrote, once each, and refuses the commit when the two disagree.
 *
 * A difference already there when this runs is kept in `wallet_drift` and allowed to stay as it is, so nobody's wallet
 * stops working over an old difference; the reconcile still reports it for a person to settle. A deliberate repair
 * goes through under `kurda.ledger_admin`, as deleting ledger rows does (migration 1751000014000).
 */

export const up = (pgm) => {
  pgm.createTable('wallet_drift', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    currency: { type: 'text', notNull: true },
    /** the balance minus its ledger's sum, when the check began */
    drift: { type: 'bigint', notNull: true },
    found_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('wallet_drift', 'wallet_drift_pkey', { primaryKey: ['user_id', 'currency'] });

  // Nothing may pay or charge while the differences are read; held only for this transaction.
  pgm.sql(`LOCK TABLE wallet_balances IN SHARE ROW EXCLUSIVE MODE`);
  pgm.sql(`
    INSERT INTO wallet_drift (user_id, currency, drift)
    SELECT COALESCE(b.user_id, s.user_id), COALESCE(b.currency, s.currency), COALESCE(b.balance, 0) - COALESCE(s.total, 0)
      FROM wallet_balances b
      FULL JOIN (SELECT user_id, currency, SUM(amount)::bigint AS total FROM wallet_ledger GROUP BY user_id, currency) s
        ON s.user_id = b.user_id AND s.currency = b.currency
     WHERE COALESCE(b.balance, 0) <> COALESCE(s.total, 0)`);

  pgm.sql(`
    CREATE OR REPLACE FUNCTION wallet_matches_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
      pair text := '|' || NEW.user_id::text || '/' || NEW.currency || '|';
      checked text := COALESCE(current_setting('kurda.wallet_checked', true), '');
      held bigint;
      total bigint;
      allowed bigint;
    BEGIN
      IF current_setting('kurda.ledger_admin', true) = 'on' THEN
        RETURN NULL;
      END IF;
      -- at commit everything is written, so one check of a pair covers all its rows in the transaction
      IF strpos(checked, pair) > 0 THEN
        RETURN NULL;
      END IF;
      PERFORM set_config('kurda.wallet_checked', checked || pair, true);
      SELECT balance INTO held FROM wallet_balances WHERE user_id = NEW.user_id AND currency = NEW.currency;
      SELECT COALESCE(SUM(amount), 0) INTO total FROM wallet_ledger WHERE user_id = NEW.user_id AND currency = NEW.currency;
      SELECT drift INTO allowed FROM wallet_drift WHERE user_id = NEW.user_id AND currency = NEW.currency;
      IF COALESCE(held, 0) - total <> COALESCE(allowed, 0) THEN
        RAISE EXCEPTION 'the % balance of % (%) differs from its ledger (%)', NEW.currency, NEW.user_id, COALESCE(held, 0), total
          USING ERRCODE = 'check_violation';
      END IF;
      RETURN NULL;
    END;
    $$`);
  pgm.sql(`
    CREATE CONSTRAINT TRIGGER wallet_balances_match_ledger AFTER INSERT OR UPDATE ON wallet_balances
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet_matches_ledger()`);
  pgm.sql(`
    CREATE CONSTRAINT TRIGGER wallet_ledger_matches_balance AFTER INSERT ON wallet_ledger
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet_matches_ledger()`);
};

export const down = (pgm) => {
  pgm.sql(`DROP TRIGGER IF EXISTS wallet_ledger_matches_balance ON wallet_ledger`);
  pgm.sql(`DROP TRIGGER IF EXISTS wallet_balances_match_ledger ON wallet_balances`);
  pgm.sql(`DROP FUNCTION IF EXISTS wallet_matches_ledger()`);
  pgm.dropTable('wallet_drift');
};
