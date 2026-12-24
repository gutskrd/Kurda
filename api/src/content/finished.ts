/**
 * What a learner has finished, as SQL. A lesson's versions share its place (skill and position), so finishing any of
 * them finishes the place, and a chapter is finished once every place in it with a published lesson is.
 */

/** Learner `user` finished the place lesson `lesson` (an alias) stands at. */
export const placeDoneSql = (lesson: string, user: string): string => `EXISTS (
       SELECT 1 FROM lesson_sessions ds JOIN lessons dl ON dl.id = ds.lesson_id
        WHERE ds.user_id = ${user} AND ds.completed_at IS NOT NULL AND dl.skill_id = ${lesson}.skill_id AND dl.position = ${lesson}.position)`;

/** Learner `user` finished every place of chapter `unit` (a units.id expression) that has a lesson out. */
export const chapterDoneSql = (unit: string, user: string): string => `(
     EXISTS (SELECT 1 FROM skills os JOIN lessons ol ON ol.skill_id = os.id WHERE os.unit_id = ${unit} AND ol.status = 'published')
     AND NOT EXISTS (
       SELECT 1 FROM (SELECT DISTINCT pl.skill_id, pl.position FROM skills ps JOIN lessons pl ON pl.skill_id = ps.id
                       WHERE ps.unit_id = ${unit} AND pl.status = 'published') place
        WHERE NOT ${placeDoneSql('place', user)}))`;

/** Chapter `unit`'s place in its course, counted from one; `unit` is an alias of units. */
export const chapterNumberSql = (unit: string): string => `(SELECT count(*)::int FROM units cu WHERE cu.course_id = ${unit}.course_id AND cu.position <= ${unit}.position)`;
