/**
 * Story writing for the admin panel: drafts, review, publishing, and the library's categories.
 *
 *   draft ──submit──▶ in_review ──publish──▶ published ──unpublish──▶ draft
 *     └──────────────publish──────────────────▲      any ──archive──▶ archived
 *
 * Only drafts and stories in review can be edited; a published story is unpublished first (games under way keep their
 * own copy), so learners always read exactly what someone published. Every change carries the editor's `lockVersion`
 * and a stale one is refused, so editors cannot silently overwrite each other.
 *
 * Review is separate from publication: only an approved story can be published. A content change (title, summary, text,
 * glossary, questions, reflections, notes, translations) resets an approved story to unreviewed; a filing change
 * (category, tradition, attribution, sources, cover, reading time) does not.
 *
 * Translations have two ways in. The whole-story save (`update`, draft or in review only) takes them with everything
 * else and counts a changed translation as changed content. `saveTranslation` corrects one language in any status but
 * archived, without unpublishing: the Kurdish approval stays and that language is marked unreviewed until
 * `reviewTranslation` (admin-translations.ts). Either way every changed language is marked unreviewed.
 *
 * `validateStory` (@kurda/shared) decides what may be saved: a draft may be unfinished but not broken; submitting and
 * publishing need the whole story. The importer and starter seeding also store through `saveStory` (story-save.ts), so
 * all three write stories the same way and link glossary terms that are headwords to their dictionary entries.
 *
 * Publishing, unpublishing, archiving, deleting, reviewing, featuring and category changes are audited with the whole
 * story before and after on its live side, beside the one-line audit of every admin call.
 */
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import {
  cefrOf,
  readingMinutes,
  storySlugFor,
  validateStory,
  type AppLocale,
  type CefrLevel,
  type StoryCategory,
  type StoryGlossEntry,
  type StoryInput,
  type StoryTranslationReviewStatus,
} from '@kurda/shared';
import { AuditService } from '../admin/audit-service.js';
import type { Cache } from '../cache/cache.js';
import { escapeLike } from '../db/like.js';
import { bustGames } from '../games/availability.js';
import { storySentenceRecordings } from '../lessonaudio/service.js';
import { AppError } from '../plugins/errors.js';
import { StoryCategoryAdmin, type CategoryInput } from './admin-categories.js';
import { STORY_COLUMNS, inTransaction, lockStory, questionsOf, storyInputOf, type StoryRow } from './admin-rows.js';
import { reviewTranslationIn, saveTranslationIn } from './admin-translations.js';
import {
  ADMIN_LIST_DEFAULT,
  ADMIN_LIST_MAX,
  type ActionContext,
  type AdminStory,
  type AdminStoryFilter,
  type AdminStoryQuestion,
  type AdminStorySummary,
  type AdminStoryVersion,
  type LocaleTranslationInput,
  type SaveOptions,
  type StoryDraft,
  type StoryReviewStatus,
  type StoryStatus,
} from './admin-types.js';
import { STORY_ORDER_SQL, UUID_RE, audioCoverage, bustStoryLists, type Executor } from './service.js';
import { canonicalContent, invalid, keepUnsent, reviewAfterChange, tidyStory, trimmedOrNull } from './story-content.js';
import { PG_FOREIGN_KEY_VIOLATION, PG_UNIQUE_VIOLATION, pgCode, saveParam, saveStory } from './story-save.js';

export {
  ADMIN_LIST_MAX,
  type ActionContext,
  type AdminStory,
  type AdminStoryFilter,
  type AdminStoryQuestion,
  type AdminStorySummary,
  type AdminStoryVersion,
  type LocaleTranslationInput,
  type SaveOptions,
  type StoryDraft,
  type StoryOrigin,
  type StoryReviewStatus,
  type StoryStatus,
} from './admin-types.js';
export { CategoryInUse, type CategoryInput } from './admin-categories.js';
export { storyInputOf } from './admin-rows.js';
export { canonicalContent, canonicalLocale, reviewAfterChange, tidyStory, translatedLocales } from './story-content.js';
export { matchGlossary, saveParam, saveStory } from './story-save.js';

/**
 * A story as the audit keeps it on one side of a status change. Stories have no version history, so on the live side
 * (just published, or about to be unpublished or archived) the audit keeps the whole story with its questions, to tell
 * later what was approved and read. A draft or story in review is noted by status alone.
 */
function auditState(
  row: StoryRow,
  status: StoryStatus,
  lockVersion: number,
  questions: readonly AdminStoryQuestion[] | null,
): Record<string, unknown> {
  const head = { status, slug: row.slug, title: row.title, lockVersion };
  return status === 'published' && questions ? { ...head, ...storyInputOf(row, questions) } : head;
}

type Transition = 'submit' | 'publish' | 'unpublish' | 'archive';

const TRANSITIONS: Record<Transition, { from: readonly StoryStatus[]; to: StoryStatus; whole: boolean; audited: boolean }> = {
  submit: { from: ['draft'], to: 'in_review', whole: true, audited: false },
  // a draft can be published straight away: one editor who is also the reviewer (once a reviewer has approved it)
  publish: { from: ['draft', 'in_review'], to: 'published', whole: true, audited: true },
  unpublish: { from: ['published'], to: 'draft', whole: false, audited: true },
  archive: { from: ['draft', 'in_review', 'published'], to: 'archived', whole: false, audited: true },
};

const DONE: Record<Transition, string> = {
  submit: 'submitted for review',
  publish: 'published',
  unpublish: 'unpublished',
  archive: 'archived',
};

export class StoryAdminService {
  private readonly audit: AuditService;
  private readonly categories: StoryCategoryAdmin;

  constructor(
    private readonly pool: pg.Pool,
    private readonly cache: Cache | null = null,
  ) {
    this.audit = new AuditService(pool);
    this.categories = new StoryCategoryAdmin(pool, this.audit, cache);
  }

  /** Stories by filter, a page at a time, each with what stands between it and publishing. */
  async list(filter: AdminStoryFilter = {}): Promise<{ stories: AdminStorySummary[]; total: number }> {
    const limit = Math.min(ADMIN_LIST_MAX, Math.max(1, filter.limit ?? ADMIN_LIST_DEFAULT));
    const offset = Math.max(0, filter.offset ?? 0);
    const q = filter.q?.trim();
    const res = await this.pool.query<StoryRow & { total: number }>(
      `SELECT ${STORY_COLUMNS}, (count(*) OVER ())::int AS total FROM stories s
       WHERE ($1::text IS NULL OR s.status = $1) AND ($2::text IS NULL OR s.dialect = $2)
         AND ($3::smallint IS NULL OR s.level = $3) AND ($4::text IS NULL OR s.category = $4)
         AND ($5::text IS NULL OR s.review_status = $5) AND ($6::boolean IS NULL OR s.featured = $6)
         AND ($7::text IS NULL OR s.title ILIKE $7 OR s.slug ILIKE $7)
       ORDER BY s.dialect, ${STORY_ORDER_SQL}
       LIMIT $8 OFFSET $9`,
      [
        filter.status ?? null,
        filter.dialect ?? null,
        filter.level ?? null,
        filter.category ?? null,
        filter.review ?? null,
        filter.featured ?? null,
        q ? `%${escapeLike(q)}%` : null,
        limit,
        offset,
      ],
    );
    const questions = await questionsOf(this.pool, res.rows.map((r) => r.id));
    return {
      total: res.rows[0]?.total ?? 0,
      stories: res.rows.map((row) => {
        const bank = questions.get(row.id) ?? [];
        const problems = validateStory(storyInputOf(row, bank), 'publish');
        return {
          id: row.id,
          slug: row.slug,
          dialect: row.dialect,
          language: row.language,
          level: row.level,
          cefr: cefrOfLevel(row.level),
          title: row.title,
          status: row.status,
          origin: row.source,
          wordCount: row.word_count,
          length: row.length,
          questionCount: bank.length,
          lockVersion: row.lock_version,
          publishedAt: row.published_at?.toISOString() ?? null,
          updatedAt: row.updated_at.toISOString(),
          category: row.category,
          tradition: row.tradition,
          reviewStatus: row.review_status,
          featured: row.featured,
          audio: audioCoverage(row.recorded_count, row.recordable_count),
          translationGroup: row.translation_group,
          problems: { errors: problems.errors.length, warnings: problems.warnings.length },
        };
      }),
    };
  }

  /** One story with its questions, its dictionary links, its recordings and its other versions, as the editor opens it. */
  async get(id: string, db: Executor = this.pool): Promise<AdminStory | null> {
    if (!UUID_RE.test(id)) return null;
    const res = await db.query<StoryRow & { reviewer_username: string | null }>(
      `SELECT ${STORY_COLUMNS}, ru.username AS reviewer_username
         FROM stories s LEFT JOIN users ru ON ru.id = s.reviewed_by WHERE s.id = $1`,
      [id],
    );
    const row = res.rows[0];
    if (!row) return null;
    const linked = row.glossary.filter((g): g is StoryGlossEntry & { entryId: string } => typeof g.entryId === 'string' && UUID_RE.test(g.entryId));
    const [questions, audio, versions, headwords] = await Promise.all([
      questionsOf(db, [id]).then((m) => m.get(id) ?? []),
      storySentenceRecordings(db, row.body),
      row.translation_group
        ? db.query<AdminStoryVersion>(
            `SELECT id, slug, title, dialect, language, status FROM stories WHERE translation_group = $1 AND id <> $2 ORDER BY dialect, language, slug`,
            [row.translation_group, id],
          )
        : null,
      linked.length > 0
        ? db.query<{ id: string; headword: string }>(`SELECT id, headword FROM dict_entries WHERE id = ANY($1::uuid[])`, [
            [...new Set(linked.map((g) => g.entryId))],
          ])
        : null,
    ]);
    const headwordOf = new Map(headwords?.rows.map((r) => [r.id, r.headword]) ?? []);
    return {
      id: row.id,
      slug: row.slug,
      dialect: row.dialect,
      language: row.language,
      level: row.level,
      cefr: cefrOfLevel(row.level),
      title: row.title,
      summary: row.summary,
      body: row.body,
      glossary: row.glossary,
      questions,
      category: row.category,
      tradition: row.tradition,
      author: row.author,
      source: row.story_source,
      sourceUrl: row.source_url,
      attributionNote: row.attribution_note,
      translations: row.translations ?? {},
      metaTranslations: row.meta_translations ?? {},
      reflections: row.reflections ?? [],
      notes: row.notes ?? [],
      sources: row.sources ?? [],
      translationReview: row.translation_review ?? {},
      cover: row.cover,
      readingMinutesOverride: row.reading_minutes,
      status: row.status,
      origin: row.source,
      wordCount: row.word_count,
      length: row.length,
      readingMinutes: row.reading_minutes ?? readingMinutes(row.dialect, row.word_count),
      lockVersion: row.lock_version,
      publishedAt: row.published_at?.toISOString() ?? null,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      featured: row.featured,
      featuredAt: row.featured_at?.toISOString() ?? null,
      reviewStatus: row.review_status,
      reviewedBy: row.reviewed_by ? { id: row.reviewed_by, username: row.reviewer_username } : null,
      reviewedAt: row.reviewed_at?.toISOString() ?? null,
      reviewNote: row.review_note,
      translationGroup: row.translation_group,
      versions: versions?.rows ?? [],
      // an entry deleted since the save is no match any more
      glossaryMatches: linked.flatMap((g) => {
        const headword = headwordOf.get(g.entryId);
        return headword === undefined ? [] : [{ term: g.term, entryId: g.entryId, headword }];
      }),
      audio,
      problems: validateStory(storyInputOf(row, questions), 'publish'),
    };
  }

  /** A new draft. Without a slug it gets one from its title (`storySlugFor`), made unique. */
  async create(input: StoryInput & { slug?: string | null }, ctx: ActionContext, options: SaveOptions = {}): Promise<AdminStory> {
    const tidy = tidyStory(input);
    // nobody has reviewed a translation that has only now been written
    const story = { ...tidy, translationReview: reviewAfterChange({ ...tidy, translations: {}, metaTranslations: {}, questions: [], reflections: [], notes: [] }, tidy, {}) };
    const validation = validateStory(story, 'draft');
    if (validation.errors.length > 0) throw invalid(validation);
    const id = await inTransaction(this.pool, async (client) => {
      const slug = input.slug ?? (await this.freeSlug(client, storySlugFor(story.title, story.dialect)));
      let created: string;
      try {
        created = (await saveStory(client, { ...story, slug }, { insert: { source: 'admin', createdBy: ctx.adminId } }))!;
      } catch (err) {
        throw this.saveError(err, slug);
      }
      if (options.sameStoryAs !== undefined) await this.linkVersions(client, created, options.sameStoryAs);
      return created;
    });
    return (await this.get(id))!;
  }

  /** `base`, or base-2, base-3, … — the first no story uses yet. */
  private async freeSlug(db: Executor, base: string): Promise<string> {
    const res = await db.query<{ slug: string }>(
      `SELECT slug FROM stories WHERE slug = $1 OR slug LIKE $2`,
      [base, `${base.slice(0, 76)}-%`],
    );
    const taken = new Set(res.rows.map((r) => r.slug));
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) {
      const candidate = `${base.slice(0, 80 - String(n).length - 1)}-${n}`;
      if (!taken.has(candidate)) return candidate;
    }
  }

  /** What Postgres refused a save for, in the editor's terms: an address in use, a category that is not there. */
  private saveError(err: unknown, slug: string): unknown {
    if (pgCode(err) === PG_UNIQUE_VIOLATION) return new AppError('SLUG_TAKEN', 409, `another story already uses the address “${slug}”`);
    if (pgCode(err) === PG_FOREIGN_KEY_VIOLATION && /category/.test((err as { constraint?: string }).constraint ?? '')) {
      return new AppError('INVALID', 422, 'the story has 1 problem to fix first', {
        errors: [{ code: 'CATEGORY_UNKNOWN', path: 'category', message: 'there is no category with this slug' }],
        warnings: [],
      });
    }
    return err;
  }

  /**
   * Replace a draft or story in review with what the editor sent, if unchanged since they loaded it. A content change
   * takes an approved story's approval away, translations included (their languages are marked unreviewed). To correct
   * a translation alone, or on a published story, use `saveTranslation`.
   */
  async update(id: string, input: StoryDraft, lockVersion: number, ctx: ActionContext, options: SaveOptions = {}): Promise<AdminStory> {
    const sent = validateStory(tidyStory(input), 'draft');
    if (sent.errors.length > 0) throw invalid(sent);
    await inTransaction(this.pool, async (client) => {
      const current = await lockStory(client, id, lockVersion);
      if (current.status !== 'draft' && current.status !== 'in_review') {
        throw new AppError(
          'NOT_EDITABLE',
          409,
          current.status === 'published' ? 'unpublish the story before editing it' : 'an archived story cannot be edited',
        );
      }
      const before = (await questionsOf(client, [id])).get(id) ?? [];
      const stored = storyInputOf(current, before);
      const tidy = tidyStory(keepUnsent(input, stored));
      const validation = validateStory(tidy, 'draft');
      if (validation.errors.length > 0) throw invalid(validation);
      const contentChanged = canonicalContent(stored) !== canonicalContent(tidy);
      const resetReview = contentChanged && current.review_status === 'approved';
      // who reviewed which translation is never taken from the editor's save: it follows from what changed
      const story = { ...tidy, translationReview: reviewAfterChange(stored, tidy, current.translation_review) };
      try {
        await saveStory(client, story, {
          id,
          set:
            `lock_version = lock_version + 1, updated_by = ${saveParam(1)}` +
            (resetReview ? `, review_status = 'unreviewed', reviewed_by = NULL, reviewed_at = NULL, review_note = NULL` : ''),
          params: [ctx.adminId],
        });
      } catch (err) {
        throw this.saveError(err, story.slug);
      }
      if (options.sameStoryAs !== undefined) await this.linkVersions(client, id, options.sameStoryAs);
    });
    return (await this.get(id))!;
  }

  /**
   * Join or leave a translation group. Joining a story without a group makes one; a story cannot join its own group.
   */
  private async linkVersions(client: Executor, id: string, otherId: string | null): Promise<void> {
    if (otherId === null) {
      await client.query(`UPDATE stories SET translation_group = NULL WHERE id = $1`, [id]);
      return;
    }
    if (otherId === id) throw new AppError('BAD_REQUEST', 400, 'a story cannot be another version of itself');
    if (!UUID_RE.test(otherId)) throw new AppError('NOT_FOUND', 404, 'no such story to link to');
    const other = await client.query<{ translation_group: string | null }>(`SELECT translation_group FROM stories WHERE id = $1 FOR UPDATE`, [otherId]);
    if (!other.rows[0]) throw new AppError('NOT_FOUND', 404, 'no such story to link to');
    let group = other.rows[0].translation_group;
    if (!group) {
      group = randomUUID();
      await client.query(`UPDATE stories SET translation_group = $2 WHERE id = $1`, [otherId, group]);
    }
    await client.query(`UPDATE stories SET translation_group = $2 WHERE id = $1`, [id, group]);
  }

  async transition(id: string, action: Transition, ctx: ActionContext & { lockVersion: number }): Promise<AdminStory> {
    const listChanged = await inTransaction(this.pool, (client) => this.transitionIn(client, id, action, ctx));
    if (listChanged) await this.libraryChanged();
    return (await this.get(id))!;
  }

  /**
   * A status change inside the caller's transaction, with every check and the audit of `transition`. Returns whether
   * the published list changed, so the caller can empty the list cache after commit. The importer's --publish goes
   * through here, so a story published from a file is checked, attributed and audited like one published in the panel.
   *
   * Publishing needs approval first (409 NOT_REVIEWED): the whole-story check says the story is complete, the review
   * says someone read it.
   */
  async transitionIn(
    client: Executor,
    id: string,
    action: Transition,
    ctx: ActionContext & { lockVersion: number },
  ): Promise<boolean> {
    const rule = TRANSITIONS[action];
    const row = await lockStory(client, id, ctx.lockVersion);
    if (!rule.from.includes(row.status)) {
      throw new AppError('BAD_STATE', 409, `a story that is ${row.status.replace('_', ' ')} cannot be ${DONE[action]}`);
    }
    const publishing = rule.to === 'published';
    // the bank is needed to check a whole story, and for the audit of a live one
    const questions =
      rule.whole || (rule.audited && row.status === 'published') ? ((await questionsOf(client, [id])).get(id) ?? []) : null;
    if (rule.whole) {
      const validation = validateStory(storyInputOf(row, questions!), 'publish');
      if (validation.errors.length > 0) throw invalid(validation);
    }
    if (publishing && row.review_status !== 'approved') {
      throw new AppError('NOT_REVIEWED', 409, 'a reviewer has to approve the story before it is published');
    }
    const after = await client.query<{ lock_version: number }>(
      `UPDATE stories SET status = $2, lock_version = lock_version + 1, updated_by = $3
              ${publishing ? ', published_by = $3, published_at = now()' : ''}
       WHERE id = $1 RETURNING lock_version`,
      [id, rule.to, ctx.adminId],
    );
    if (rule.audited) {
      await this.audit.record(client, {
        adminId: ctx.adminId,
        action: `story.${action}`,
        targetType: 'story',
        targetId: id,
        before: auditState(row, row.status, row.lock_version, questions),
        after: auditState(row, rule.to, after.rows[0]!.lock_version, questions),
        reason: ctx.reason ?? null,
        requestId: ctx.requestId ?? null,
      });
    }
    return row.status === 'published' || publishing;
  }

  /**
   * Approve a story, or withdraw approval, with a note. Withdrawing approval from a live story is refused; unpublish it
   * first.
   */
  async review(id: string, input: { approved: boolean; note?: string | null }, ctx: ActionContext & { lockVersion: number }): Promise<AdminStory> {
    await inTransaction(this.pool, async (client) => this.reviewIn(client, id, input, ctx));
    return (await this.get(id))!;
  }

  /** `review` inside the caller's transaction (the importer approves what it publishes, as the editor it publishes for). */
  async reviewIn(
    client: Executor,
    id: string,
    input: { approved: boolean; note?: string | null },
    ctx: ActionContext & { lockVersion: number },
  ): Promise<void> {
    const row = await lockStory(client, id, ctx.lockVersion);
    if (row.status === 'archived') throw new AppError('BAD_STATE', 409, 'an archived story is not reviewed');
    if (!input.approved && row.status === 'published') {
      throw new AppError('BAD_STATE', 409, 'unpublish the story before withdrawing its approval');
    }
    const status: StoryReviewStatus = input.approved ? 'approved' : 'unreviewed';
    const note = trimmedOrNull(input.note);
    const after = await client.query<{ lock_version: number }>(
      `UPDATE stories SET review_status = $2, reviewed_by = $3, reviewed_at = now(), review_note = $4,
              lock_version = lock_version + 1, updated_by = $3
       WHERE id = $1 RETURNING lock_version`,
      [id, status, ctx.adminId, note],
    );
    await this.audit.record(client, {
      adminId: ctx.adminId,
      action: 'story.review',
      targetType: 'story',
      targetId: id,
      before: { slug: row.slug, reviewStatus: row.review_status, reviewNote: row.review_note, lockVersion: row.lock_version },
      after: { slug: row.slug, reviewStatus: status, reviewNote: note, lockVersion: after.rows[0]!.lock_version },
      reason: ctx.reason ?? null,
      requestId: ctx.requestId ?? null,
    });
  }

  /**
   * Correct one language of a story (text, title, summary, questions, reflections, notes) in any status but archived,
   * without taking it offline. The Kurdish is untouched, so the approval stays; the language is marked unreviewed. Only
   * that language's problems refuse the save (422 INVALID with paths). Audited with the language before and after; a
   * live story's lists refresh at once.
   */
  async saveTranslation(
    id: string,
    locale: AppLocale,
    input: LocaleTranslationInput,
    ctx: ActionContext & { lockVersion: number },
  ): Promise<AdminStory> {
    const live = await inTransaction(this.pool, (client) => saveTranslationIn(client, this.audit, id, locale, input, ctx));
    if (live) await this.libraryChanged();
    return (await this.get(id))!;
  }

  /**
   * Record whether a native speaker has read one language's translation, with who, when and a note. Learners see
   * translations either way; this is the editors' record. Audited.
   */
  async reviewTranslation(
    id: string,
    locale: AppLocale,
    input: { status: StoryTranslationReviewStatus; note?: string | null },
    ctx: ActionContext & { lockVersion: number },
  ): Promise<AdminStory> {
    await inTransaction(this.pool, (client) => reviewTranslationIn(client, this.audit, id, locale, input, ctx));
    return (await this.get(id))!;
  }

  /** Put a story in the library's Featured row, or take it out. A live story's row changes at once. */
  async feature(id: string, featured: boolean, ctx: ActionContext & { lockVersion: number }): Promise<AdminStory> {
    const live = await inTransaction(this.pool, async (client) => {
      const row = await lockStory(client, id, ctx.lockVersion);
      if (row.status === 'archived') throw new AppError('BAD_STATE', 409, 'an archived story cannot be featured');
      const after = await client.query<{ lock_version: number }>(
        `UPDATE stories SET featured = $2,
                featured_at = CASE WHEN $2::boolean THEN COALESCE(CASE WHEN featured THEN featured_at END, now()) END,
                lock_version = lock_version + 1, updated_by = $3
         WHERE id = $1 RETURNING lock_version`,
        [id, featured, ctx.adminId],
      );
      await this.audit.record(client, {
        adminId: ctx.adminId,
        action: 'story.feature',
        targetType: 'story',
        targetId: id,
        before: { slug: row.slug, featured: row.featured, lockVersion: row.lock_version },
        after: { slug: row.slug, featured, lockVersion: after.rows[0]!.lock_version },
        requestId: ctx.requestId ?? null,
      });
      return row.status === 'published';
    });
    if (live) await bustStoryLists(this.cache);
    return (await this.get(id))!;
  }

  /**
   * Delete a story nobody has played. Games reference their story (the foreign key refuses the delete), so a used story
   * answers 409 IN_USE: archive it instead. The audit keeps the whole story so a deletion can be undone by hand.
   */
  async delete(id: string, ctx: ActionContext & { lockVersion: number }): Promise<void> {
    let wasPublished = false;
    try {
      await inTransaction(this.pool, async (client) => {
        const row = await lockStory(client, id, ctx.lockVersion);
        const questions = (await questionsOf(client, [id])).get(id) ?? [];
        await client.query(`DELETE FROM stories WHERE id = $1`, [id]);
        wasPublished = row.status === 'published';
        await this.audit.record(client, {
          adminId: ctx.adminId,
          action: 'story.delete',
          targetType: 'story',
          targetId: id,
          before: { ...storyInputOf(row, questions), slug: row.slug, status: row.status, origin: row.source },
          after: null,
          requestId: ctx.requestId ?? null,
        });
      });
    } catch (err) {
      if (pgCode(err) === PG_FOREIGN_KEY_VIOLATION) {
        throw new AppError('IN_USE', 409, 'this story has been played, so it cannot be deleted. Archive it instead');
      }
      throw err;
    }
    if (wasPublished) await this.libraryChanged();
  }

  /** What readers list and what the games are made of are read again: neither may show a story as it was. */
  private async libraryChanged(): Promise<void> {
    await Promise.all([bustStoryLists(this.cache), bustGames(this.cache)]);
  }

  // ── categories (admin-categories.ts) ──────────────────────────────────────

  async listCategories(): Promise<StoryCategory[]> {
    return this.categories.list();
  }

  /** A new category, at the end of the list unless a position is given. The library's filters change at once. */
  async createCategory(slug: string, input: CategoryInput, ctx: ActionContext): Promise<StoryCategory> {
    return this.categories.create(slug, input, ctx);
  }

  async updateCategory(slug: string, input: CategoryInput, ctx: ActionContext): Promise<StoryCategory> {
    return this.categories.update(slug, input, ctx);
  }

  /** Delete a category; one with stories is refused with their count (409 IN_USE) unless forced, which leaves them unfiled. */
  async deleteCategory(slug: string, force: boolean, ctx: ActionContext): Promise<{ slug: string; deleted: true; unfiled: number }> {
    return this.categories.delete(slug, force, ctx);
  }
}

/** The CEFR name of a stored level, or null for a level outside the scale (a row written before the scale, or by hand). */
function cefrOfLevel(level: number): CefrLevel | null {
  return level >= 1 && level <= 5 && Number.isInteger(level) ? cefrOf(level as 1 | 2 | 3 | 4 | 5) : null;
}
