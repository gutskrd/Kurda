/**
 * Road certificates (api/src/certificates): the register a certificate's number is checked against. A row is one
 * certificate as printed, and is never changed afterwards: a better stamp, a longer road or a corrected name is a new
 * row with a new number, and the row it replaces only learns which one replaced it. A row can be withdrawn once, by
 * staff, and goes with its holder's user row.
 */

export const up = (pgm) => {
  pgm.createTable('certificates', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    /** the number printed on it and in its QR code: 16 characters of Crockford's base 32 (shared/src/certificate.ts) */
    code: { type: 'text', notNull: true, unique: true, check: "code ~ '^[0-9A-HJKMNP-TV-Z]{16}$'" },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    /** the course it is for, by slug */
    course: { type: 'text', notNull: true, check: 'char_length(course) BETWEEN 1 AND 80' },
    /** the name printed on it */
    name: { type: 'text', notNull: true, check: 'char_length(name) BETWEEN 2 AND 60' },
    /** the language its words are printed in */
    locale: { type: 'text', notNull: true, check: "locale IN ('ku', 'ckb', 'en', 'nl', 'de', 'es', 'fr', 'tr', 'ar')" },
    /** its stamp: every lesson finished once, twice or three times */
    tier: { type: 'smallint', notNull: true, check: 'tier BETWEEN 1 AND 3' },
    /** the road's size when the stamp was earned */
    chapters: { type: 'integer', notNull: true, check: 'chapters >= 1' },
    lessons: { type: 'integer', notNull: true, check: 'lessons >= 1' },
    /** the day the stamp was earned, in the holder's own time zone; a corrected copy keeps it */
    earned_on: { type: 'date', notNull: true },
    /** why this row was made: earned (a first certificate, a better stamp or a longer road) or corrected (name or language) */
    reason: { type: 'text', notNull: true, check: "reason IN ('earned', 'corrected')" },
    issued_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    // checked at commit: the row being replaced is marked first, so there is never a moment with two current ones
    replaced_by: { type: 'uuid', references: 'certificates', deferrable: true, deferred: true },
    withdrawn_at: { type: 'timestamptz' },
    withdrawn_reason: { type: 'text', check: 'withdrawn_reason IS NULL OR char_length(withdrawn_reason) BETWEEN 1 AND 500' },
    withdrawn_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
  });
  pgm.addConstraint('certificates', 'certificates_withdrawn_whole', { check: '(withdrawn_at IS NULL) = (withdrawn_reason IS NULL)' });
  // One current certificate per holder and course: the rest were replaced.
  pgm.createIndex('certificates', ['user_id', 'course'], { name: 'certificates_one_current', unique: true, where: 'replaced_by IS NULL' });
  pgm.createIndex('certificates', ['user_id', 'issued_at']);

  // What was printed never changes: only who replaced it, set once, and its withdrawal, set once.
  pgm.sql(`
    CREATE FUNCTION certificates_guard() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.code IS DISTINCT FROM OLD.code OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.course IS DISTINCT FROM OLD.course
         OR NEW.name IS DISTINCT FROM OLD.name OR NEW.locale IS DISTINCT FROM OLD.locale OR NEW.tier IS DISTINCT FROM OLD.tier
         OR NEW.chapters IS DISTINCT FROM OLD.chapters OR NEW.lessons IS DISTINCT FROM OLD.lessons
         OR NEW.earned_on IS DISTINCT FROM OLD.earned_on OR NEW.reason IS DISTINCT FROM OLD.reason
         OR NEW.issued_at IS DISTINCT FROM OLD.issued_at THEN
        RAISE EXCEPTION 'a certificate is never changed once issued';
      END IF;
      IF OLD.replaced_by IS NOT NULL AND NEW.replaced_by IS DISTINCT FROM OLD.replaced_by AND NEW.replaced_by IS NOT NULL THEN
        RAISE EXCEPTION 'a certificate is replaced once';
      END IF;
      IF OLD.withdrawn_at IS NOT NULL AND (NEW.withdrawn_at IS DISTINCT FROM OLD.withdrawn_at OR NEW.withdrawn_reason IS DISTINCT FROM OLD.withdrawn_reason) THEN
        RAISE EXCEPTION 'a certificate is withdrawn once';
      END IF;
      RETURN NEW;
    END;
    $$`);
  pgm.sql(`CREATE TRIGGER certificates_guard BEFORE UPDATE ON certificates FOR EACH ROW EXECUTE FUNCTION certificates_guard()`);
};

export const down = (pgm) => {
  pgm.sql('DROP TRIGGER IF EXISTS certificates_guard ON certificates');
  pgm.sql('DROP FUNCTION IF EXISTS certificates_guard()');
  pgm.dropTable('certificates');
};
