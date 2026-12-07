/**
 * Sensitive tags (age, gender, ethnicity) are special-category data, claimed on explicit consent, which under Dutch
 * law a person gives alone only from 16. Claiming one now needs an account known to be 16 or over (api/src/tags), and
 * any already claimed by someone known to be under 16 is deleted here, as answering the birth month question deletes
 * them from now on. The age is worked out as `minorSql` does (api/src/users/age.ts), with 16 in place of 18.
 */

export const up = (pgm) => {
  pgm.sql(`
    DELETE FROM user_tags ut
     USING tags t, users u
     WHERE t.id = ut.tag_id AND u.id = ut.user_id AND t.sensitive
       AND u.birth_year IS NOT NULL
       AND extract(year FROM now() AT TIME ZONE 'UTC')::int - u.birth_year
           - CASE WHEN extract(month FROM now() AT TIME ZONE 'UTC')::int <= u.birth_month THEN 1 ELSE 0 END < 16
  `);
};

/** Nothing to undo: the tags deleted were never anyone's to keep, and are not written down anywhere else. */
export const down = () => {};
