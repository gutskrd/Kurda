/**
 * Correcting and reviewing one interface language of a story, in any status but archived and without taking it offline.
 * The Kurdish is untouched, so its approval stays; only that language's problems refuse a save, and a changed language
 * is marked unreviewed until a native speaker reads it.
 */
import {
  validateStory,
  type AppLocale,
  type StoryInput,
  type StoryTranslationReviewEntry,
  type StoryTranslationReviewStatus,
  type StoryValidation,
} from '@kurda/shared';
import type { AuditService } from '../admin/audit-service.js';
import { AppError } from '../plugins/errors.js';
import { lockStory, questionsOf, storyInputOf } from './admin-rows.js';
import type { ActionContext, LocaleTranslationInput } from './admin-types.js';
import type { Executor } from './service.js';
import { canonicalLocale, invalid, tidyStory, translatedLocales, trimmedOrNull } from './story-content.js';

/** The problems of a whole-story check that are about one language's translation, and nothing else. */
function localeProblems(problems: StoryValidation['errors'], locale: string): StoryValidation['errors'] {
  const own = new RegExp(
    `^(?:(?:translations|metaTranslations)\\.${locale}|(?:questions|reflections|notes)\\[\\d+\\]\\.translations\\.${locale})(?:$|[.[])`,
  );
  return problems.filter((p) => own.test(p.path));
}

/** `story` with one language's parts replaced by what `input` says of them. */
function withLocale(story: StoryInput, locale: string, input: LocaleTranslationInput): StoryInput {
  const put = <T>(map: Record<string, T> | undefined, value: T | null | undefined): Record<string, T> => {
    const next = { ...(map ?? {}) };
    if (value === null || value === undefined) delete next[locale];
    else next[locale] = value;
    return next;
  };
  const next: StoryInput = { ...story };
  if (input.body !== undefined) next.translations = put(story.translations, input.body);
  if (input.title !== undefined || input.summary !== undefined) {
    const was = story.metaTranslations?.[locale] ?? {};
    const meta = {
      ...was,
      ...(input.title !== undefined ? { title: input.title ?? undefined } : {}),
      ...(input.summary !== undefined ? { summary: input.summary ?? undefined } : {}),
    };
    next.metaTranslations = put(story.metaTranslations, meta);
  }
  if (input.questions) next.questions = story.questions.map((q, i) => ({ ...q, translations: put(q.translations, input.questions![i]) }));
  if (input.reflections) next.reflections = (story.reflections ?? []).map((r, i) => ({ ...r, translations: put(r.translations, input.reflections![i]) }));
  if (input.notes) next.notes = (story.notes ?? []).map((n, i) => ({ ...n, translations: put(n.translations, input.notes![i]) }));
  return next;
}

/**
 * `saveTranslation` inside the caller's transaction, audited with the language before and after. Returns whether the
 * story is live, so the caller can empty the list cache after commit; false too when nothing changed.
 */
export async function saveTranslationIn(
  client: Executor,
  audit: AuditService,
  id: string,
  locale: AppLocale,
  input: LocaleTranslationInput,
  ctx: ActionContext & { lockVersion: number },
): Promise<boolean> {
  const row = await lockStory(client, id, ctx.lockVersion);
  if (row.status === 'archived') throw new AppError('NOT_EDITABLE', 409, 'an archived story cannot be edited');
  const questions = (await questionsOf(client, [id])).get(id) ?? [];
  const before = storyInputOf(row, questions);
  for (const [field, list, have] of [
    ['questions', input.questions, questions.length],
    ['reflections', input.reflections, before.reflections?.length ?? 0],
    ['notes', input.notes, before.notes?.length ?? 0],
  ] as const) {
    if (list && list.length !== have) {
      throw invalid({
        errors: [{ code: 'TRANSLATION_COUNT', path: field, message: `the story has ${have} ${field} and this translation ${list.length}: send one for each, in order` }],
        warnings: [],
      });
    }
  }
  const after = tidyStory(withLocale(before, locale, input));
  const checked = validateStory(after, 'draft');
  const errors = localeProblems(checked.errors, locale);
  if (errors.length > 0) throw invalid({ errors, warnings: localeProblems(checked.warnings, locale) });
  const was = canonicalLocale(before, locale);
  if (canonicalLocale(after, locale) === was) return false;

  const review = { ...(row.translation_review ?? {}) };
  if (translatedLocales(after).includes(locale)) review[locale] = { status: 'unreviewed' };
  else delete review[locale];
  const res = await client.query<{ lock_version: number }>(
    `UPDATE stories SET translations = $2::jsonb, meta_translations = $3::jsonb, reflections = $4::jsonb, notes = $5::jsonb,
            translation_review = $6::jsonb, lock_version = lock_version + 1, updated_by = $7
      WHERE id = $1 RETURNING lock_version`,
    [
      id,
      JSON.stringify(after.translations),
      JSON.stringify(after.metaTranslations ?? {}),
      JSON.stringify(after.reflections ?? []),
      JSON.stringify(after.notes ?? []),
      JSON.stringify(review),
      ctx.adminId,
    ],
  );
  // the questions keep their ids (a game's plan names them): only their translations change
  if (input.questions) {
    await client.query(
      `UPDATE story_questions q SET translations = t.translations
         FROM jsonb_to_recordset($2::jsonb) AS t(id uuid, translations jsonb)
        WHERE q.id = t.id AND q.story_id = $1`,
      [id, JSON.stringify(questions.map((q, i) => ({ id: q.id, translations: after.questions[i]!.translations ?? {} })))],
    );
  }
  await audit.record(client, {
    adminId: ctx.adminId,
    action: 'story.translation',
    targetType: 'story',
    targetId: id,
    before: { slug: row.slug, status: row.status, locale, translation: JSON.parse(was), review: row.translation_review?.[locale] ?? null, lockVersion: row.lock_version },
    after: { slug: row.slug, status: row.status, locale, translation: JSON.parse(canonicalLocale(after, locale)), review: review[locale] ?? null, lockVersion: res.rows[0]!.lock_version },
    reason: ctx.reason ?? null,
    requestId: ctx.requestId ?? null,
  });
  return row.status === 'published';
}

/** `reviewTranslation` inside the caller's transaction, audited. */
export async function reviewTranslationIn(
  client: Executor,
  audit: AuditService,
  id: string,
  locale: AppLocale,
  input: { status: StoryTranslationReviewStatus; note?: string | null },
  ctx: ActionContext & { lockVersion: number },
): Promise<void> {
  const row = await lockStory(client, id, ctx.lockVersion);
  if (row.status === 'archived') throw new AppError('BAD_STATE', 409, 'an archived story is not reviewed');
  const questions = (await questionsOf(client, [id])).get(id) ?? [];
  if (!translatedLocales(storyInputOf(row, questions)).includes(locale)) {
    throw new AppError('NOTHING_TO_REVIEW', 409, 'the story has no translation in this language yet');
  }
  const note = trimmedOrNull(input.note);
  const entry: StoryTranslationReviewEntry = { status: input.status, by: ctx.adminId, at: new Date().toISOString(), ...(note ? { note } : {}) };
  const res = await client.query<{ lock_version: number }>(
    `UPDATE stories SET translation_review = jsonb_set(translation_review, ARRAY[$2::text], $3::jsonb, true),
            lock_version = lock_version + 1, updated_by = $4
      WHERE id = $1 RETURNING lock_version`,
    [id, locale, JSON.stringify(entry), ctx.adminId],
  );
  await audit.record(client, {
    adminId: ctx.adminId,
    action: 'story.translation.review',
    targetType: 'story',
    targetId: id,
    before: { slug: row.slug, locale, review: row.translation_review?.[locale] ?? null, lockVersion: row.lock_version },
    after: { slug: row.slug, locale, review: entry, lockVersion: res.rows[0]!.lock_version },
    reason: ctx.reason ?? null,
    requestId: ctx.requestId ?? null,
  });
}
