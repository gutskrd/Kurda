/**
 * The gift vault (shared/src/vault.ts): a Hevalo+ member who is a known adult sells gifts they were given back to
 * Hevalo for Zêr. A gift row keeps how many of its units were sold (`gifts.sold`), which only ever grows, so the row
 * stays as the record that it was given while what was sold leaves the person's collection. Each sale is kept
 * append-only in `vault_sales`, with the units it took from each gift and what they paid in `vault_sale_items`; a sale
 * goes only with its seller's user row. One request key makes one sale, ever.
 */

export const up = (pgm) => {
  pgm.addColumn('gifts', { sold: { type: 'integer', notNull: true, default: 0 } });
  pgm.addConstraint('gifts', 'gifts_sold_range', { check: 'sold BETWEEN 0 AND quantity' });
  pgm.sql(`
    CREATE FUNCTION gifts_sold_only_grows() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.sold < OLD.sold THEN
        RAISE EXCEPTION 'a gift unit once sold stays sold';
      END IF;
      RETURN NEW;
    END;
    $$`);
  pgm.sql(`CREATE TRIGGER gifts_sold_only_grows BEFORE UPDATE OF sold ON gifts FOR EACH ROW EXECUTE FUNCTION gifts_sold_only_grows()`);

  pgm.createTable('vault_sales', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    /** who sold: the gifts' recipient */
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    sku: { type: 'text', notNull: true, references: 'shop_items' },
    units: { type: 'integer', notNull: true, check: 'units >= 1' },
    /** what the sale paid, credited to the seller's wallet as 'vault_sale' */
    zer: { type: 'integer', notNull: true, check: 'zer >= 1' },
    /** the share of the giver's price it paid at */
    rate: { type: 'numeric(4,3)', notNull: true, check: 'rate > 0 AND rate <= 1' },
    /** the UTC month the sale counts toward, as its first day */
    month: { type: 'date', notNull: true, check: 'extract(day FROM month) = 1' },
    idempotency_key: { type: 'text', notNull: true, check: 'char_length(idempotency_key) BETWEEN 1 AND 200' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('vault_sales', 'vault_sales_one_per_key', { unique: ['user_id', 'idempotency_key'] });
  pgm.createIndex('vault_sales', ['user_id', 'month']);
  pgm.createIndex('vault_sales', ['user_id', { name: 'created_at', sort: 'DESC' }, { name: 'id', sort: 'DESC' }], { name: 'vault_sales_history_idx' });

  pgm.createTable('vault_sale_items', {
    sale_id: { type: 'uuid', notNull: true, references: 'vault_sales', onDelete: 'CASCADE' },
    gift_id: { type: 'uuid', notNull: true, references: 'gifts', onDelete: 'CASCADE' },
    units: { type: 'integer', notNull: true, check: 'units >= 1' },
    /** what the giver paid for one unit */
    unit_price: { type: 'integer', notNull: true, check: 'unit_price >= 1' },
    zer: { type: 'integer', notNull: true, check: 'zer >= 1' },
  });
  pgm.addConstraint('vault_sale_items', 'vault_sale_items_pkey', { primaryKey: ['sale_id', 'gift_id'] });
  pgm.createIndex('vault_sale_items', ['gift_id']);

  // Append-only: nothing changes a row, and a row goes only with its seller's user row.
  pgm.sql(`
    CREATE FUNCTION vault_sales_guard() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        IF TG_TABLE_NAME = 'vault_sales' THEN
          IF NOT EXISTS (SELECT 1 FROM users u WHERE u.id = OLD.user_id) THEN
            RETURN OLD;
          END IF;
        ELSIF NOT EXISTS (SELECT 1 FROM vault_sales s JOIN users u ON u.id = s.user_id WHERE s.id = OLD.sale_id) THEN
          RETURN OLD;
        END IF;
      END IF;
      RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
    END;
    $$`);
  for (const table of ['vault_sales', 'vault_sale_items']) {
    pgm.sql(`CREATE TRIGGER ${table}_guard BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION vault_sales_guard()`);
    pgm.sql(`CREATE TRIGGER ${table}_no_truncate BEFORE TRUNCATE ON ${table} FOR EACH STATEMENT EXECUTE FUNCTION vault_sales_guard()`);
  }
};

/** Takes the vault away: what it paid stays in the wallets and their ledgers, and the units it took count as held again. */
export const down = (pgm) => {
  pgm.dropTable('vault_sale_items');
  pgm.dropTable('vault_sales');
  pgm.sql(`DROP FUNCTION vault_sales_guard()`);
  pgm.sql(`DROP TRIGGER gifts_sold_only_grows ON gifts`);
  pgm.sql(`DROP FUNCTION gifts_sold_only_grows()`);
  pgm.dropConstraint('gifts', 'gifts_sold_range');
  pgm.dropColumn('gifts', 'sold');
};
