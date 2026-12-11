/**
 * Gardens and Gewher (docs/garden.md, @kurda/shared garden.ts and gewher.ts).
 *
 * Gewher comes back as the garden's gems, earned by everyone and never sold. It is written under a ledger code of its
 * own, 'gewher', so new rows never mix with the retired 'gems' history (migration 1751000830000), which stays as it was.
 * Gems also buy potions, so the potion ledger takes a purchase beside a chest's find and a drink.
 *
 * Each learner's tree moves into the middle square of a new garden with everything it grew, its harvests and the water
 * it held, and the garden's well stands beside it, full; each kind bought for Zêr and not growing is planted round them
 * as a sapling, the first ring in landing order, and any beyond the first ring waits in the shed. `user_trees` and
 * `user_tree_kinds` stay for the way back.
 */

/** Where every garden's well stands (shared `GARDEN_FIRST_WELL`). */
const WELL = [4, 2];

/** The first ring's squares in the order new things land (shared `LANDING_ORDER` after the middle), the well's left out. */
const FIRST_RING = [[4, 4], [4, 3], [4, 2], [3, 2], [2, 2], [2, 3], [2, 4], [3, 4]].filter(([u, v]) => u !== WELL[0] || v !== WELL[1]);

/** Drops each held a half drop apart in the garden, which counts growth in halves. */
const HALVES = 2;

export const up = (pgm) => {
  // The ledger takes Gewher again; the old 'gems' rows keep their history, and nothing writes that code any more.
  pgm.sql(`
    DO $$
    DECLARE c record;
    BEGIN
      FOR c IN SELECT conname, conrelid::regclass AS tbl FROM pg_constraint
                WHERE contype = 'c' AND conrelid IN ('wallet_ledger'::regclass, 'wallet_balances'::regclass)
                  AND pg_get_constraintdef(oid) LIKE '%currency%'
      LOOP
        EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', c.tbl, c.conname);
      END LOOP;
    END $$`);
  pgm.sql(`ALTER TABLE wallet_ledger ADD CONSTRAINT wallet_ledger_currency_check CHECK (currency IN ('zer', 'gems', 'gewher'))`);
  pgm.sql(`ALTER TABLE wallet_ledger ADD CONSTRAINT wallet_ledger_written CHECK (currency IN ('zer', 'gewher')) NOT VALID`);
  pgm.sql(`ALTER TABLE wallet_balances ADD CONSTRAINT wallet_balances_currency_check CHECK (currency IN ('zer', 'gewher'))`);

  pgm.createTable('gardens', {
    user_id: { type: 'uuid', primaryKey: true, references: 'users', onDelete: 'CASCADE' },
    level: { type: 'smallint', notNull: true, default: 1, check: 'level BETWEEN 1 AND 3' },
    /** drops held, not yet poured */
    water: { type: 'integer', notNull: true, default: 0, check: 'water BETWEEN 0 AND 9999' },
    /** drops ever poured into the garden: what opens more land and the sun stone */
    poured: { type: 'integer', notNull: true, default: 0, check: 'poured >= 0' },
    /** when the well was last fetched, which starts its rest; null while it never has been */
    fetched_at: { type: 'timestamptz' },
    /** the request that fetched it last, so the same request tried again fetches once */
    fetch_id: { type: 'uuid' },
    /** the last of the learner's own days that counted for the harvest kinds' gathering; null before the first */
    tended_on: { type: 'date' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createTable('garden_things', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    user_id: { type: 'uuid', notNull: true, references: 'gardens', onDelete: 'CASCADE' },
    kind: { type: 'text', notNull: true },
    /** its square; both null while it waits in the shed */
    u: { type: 'smallint', check: 'u BETWEEN 0 AND 6' },
    v: { type: 'smallint', check: 'v BETWEEN 0 AND 6' },
    /** half drops given */
    growth: { type: 'integer', notNull: true, default: 0, check: 'growth >= 0' },
    harvests: { type: 'integer', notNull: true, default: 0, check: 'harvests >= 0' },
    /** gems a harvest kind has gathered and waits to be picked for */
    held: { type: 'integer', notNull: true, default: 0, check: 'held BETWEEN 0 AND 1000' },
    /** how it came to the garden: the first sapling, moved in from the tree, bought, earned, or the gift flower chosen */
    source: { type: 'text', notNull: true, check: "source IN ('start', 'tree', 'bought', 'keepsake', 'gift')" },
    /** planting order, which decides who drinks first */
    seq: { type: 'bigserial', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('garden_things', 'garden_things_square_whole', { check: '(u IS NULL) = (v IS NULL)' });
  pgm.createIndex('garden_things', ['user_id', 'u', 'v'], { name: 'garden_things_one_per_square', unique: true, where: 'u IS NOT NULL' });
  pgm.createIndex('garden_things', ['user_id', 'kind'], { name: 'garden_things_keepsake_once', unique: true, where: "source = 'keepsake'" });
  pgm.createIndex('garden_things', ['user_id', 'seq']);

  // What a chest held in gems, beside the Zêr it already records.
  pgm.addColumns('user_quests', {
    gewher: { type: 'smallint', notNull: true, default: 0, check: 'gewher >= 0' },
  });

  // A potion bought with gems is a third way onto the shelf.
  pgm.sql(`
    DO $$
    DECLARE c record;
    BEGIN
      FOR c IN SELECT conname FROM pg_constraint
                WHERE contype = 'c' AND conrelid = 'potion_ledger'::regclass AND pg_get_constraintdef(oid) LIKE '%reason%'
      LOOP
        EXECUTE format('ALTER TABLE potion_ledger DROP CONSTRAINT %I', c.conname);
      END LOOP;
    END $$`);
  pgm.addConstraint('potion_ledger', 'potion_ledger_reason_check', { check: "reason IN ('chest', 'bought', 'drink')" });

  // Every tree moves into the middle of a garden of its own, with its water, growth and harvests.
  pgm.sql(`
    INSERT INTO gardens (user_id, water, poured, created_at)
    SELECT user_id, water, waterings, planted_on
      FROM user_trees`);
  pgm.sql(`
    INSERT INTO garden_things (user_id, kind, u, v, growth, harvests, source)
    SELECT user_id, species, 3, 3, LEAST(waterings, 1000000) * ${HALVES}, harvests, 'tree'
      FROM user_trees`);
  pgm.sql(`INSERT INTO garden_things (user_id, kind, u, v, source) SELECT user_id, 'well', ${WELL[0]}, ${WELL[1]}, 'start' FROM gardens`);
  // Each kind bought and not the one growing is planted round it as a sapling, the first ring first, then the shed.
  const squares = FIRST_RING.map(([u, v], i) => `(${i + 1}, ${u}, ${v})`).join(', ');
  pgm.sql(`
    WITH owned AS (
      SELECT k.user_id, k.species, row_number() OVER (PARTITION BY k.user_id ORDER BY k.bought_at, k.species) AS n
        FROM user_tree_kinds k
        JOIN user_trees t ON t.user_id = k.user_id
       WHERE k.species <> t.species
    )
    INSERT INTO garden_things (user_id, kind, u, v, source)
    SELECT o.user_id, o.species, s.u, s.v, 'tree'
      FROM owned o
      LEFT JOIN (VALUES ${squares}) AS s(n, u, v) ON s.n = o.n
     ORDER BY o.user_id, o.n`);
};

export const down = (pgm) => {
  pgm.sql(`DELETE FROM potion_ledger WHERE reason = 'bought'`);
  pgm.dropConstraint('potion_ledger', 'potion_ledger_reason_check');
  pgm.addConstraint('potion_ledger', 'potion_ledger_reason_check', { check: "reason IN ('chest','drink')" });
  pgm.dropColumns('user_quests', ['gewher']);
  pgm.dropTable('garden_things');
  pgm.dropTable('gardens');
  pgm.sql(`SET LOCAL kurda.ledger_admin = 'on'`);
  pgm.sql(`DELETE FROM wallet_ledger WHERE currency = 'gewher'`);
  pgm.sql(`DELETE FROM wallet_balances WHERE currency = 'gewher'`);
  pgm.sql(`ALTER TABLE wallet_ledger DROP CONSTRAINT wallet_ledger_written`);
  pgm.sql(`ALTER TABLE wallet_ledger DROP CONSTRAINT wallet_ledger_currency_check`);
  pgm.sql(`ALTER TABLE wallet_balances DROP CONSTRAINT wallet_balances_currency_check`);
  pgm.sql(`ALTER TABLE wallet_ledger ADD CONSTRAINT wallet_ledger_currency_check CHECK (currency IN ('zer', 'gems'))`);
  pgm.sql(`ALTER TABLE wallet_ledger ADD CONSTRAINT wallet_ledger_zer_only CHECK (currency = 'zer') NOT VALID`);
  pgm.sql(`ALTER TABLE wallet_balances ADD CONSTRAINT wallet_balances_currency_check CHECK (currency IN ('zer', 'gems'))`);
  pgm.sql(`ALTER TABLE wallet_balances ADD CONSTRAINT wallet_balances_zer_only CHECK (currency = 'zer')`);
};
