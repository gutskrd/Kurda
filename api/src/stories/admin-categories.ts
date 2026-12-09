/**
 * The library's story categories as staff keep them: names in every app language with English required, a position in
 * the list, and a delete that refuses while stories are filed under the category unless forced. Every change is audited
 * and changes the library's filters at once.
 */
import type pg from 'pg';
import { STORY_CATEGORY_NAME_MAX, isAppLocale, type StoryCategory, type StoryValidation } from '@kurda/shared';
import type { AuditService } from '../admin/audit-service.js';
import type { Cache } from '../cache/cache.js';
import { AppError } from '../plugins/errors.js';
import { inTransaction } from './admin-rows.js';
import type { ActionContext } from './admin-types.js';
import { bustStoryLists } from './service.js';
import { PG_UNIQUE_VIOLATION, pgCode } from './story-save.js';

/** A category as an editor writes it. */
export interface CategoryInput {
  name: Record<string, string>;
  position?: number | null;
}

/** The stories a category holds, when it cannot be deleted for them. */
export class CategoryInUse extends AppError {
  constructor(count: number) {
    super('IN_USE', 409, `${count} stor${count === 1 ? 'y is' : 'ies are'} filed under this category — move them first, or force the delete`, { count });
  }
}

/** A category's name as stored: every language trimmed, a blank one dropped, English required. */
function categoryName(name: Record<string, string>): StoryCategory['name'] {
  const errors: StoryValidation['errors'] = [];
  const out: Record<string, string> = {};
  for (const [locale, text] of Object.entries(name)) {
    if (!isAppLocale(locale)) {
      errors.push({ code: 'CATEGORY_LOCALE', path: `name.${locale}`, message: `“${locale}” is not a language the app is offered in` });
      continue;
    }
    const t = typeof text === 'string' ? text.trim() : '';
    if (t.length > STORY_CATEGORY_NAME_MAX) {
      errors.push({ code: 'CATEGORY_NAME_TOO_LONG', path: `name.${locale}`, message: `keep a name to ${STORY_CATEGORY_NAME_MAX} characters` });
    }
    if (t) out[locale] = t;
  }
  if (!out.en) errors.push({ code: 'CATEGORY_NAME_EMPTY', path: 'name.en', message: 'give the category an English name' });
  if (errors.length > 0) throw new AppError('INVALID', 422, `the category has ${errors.length} problem${errors.length === 1 ? '' : 's'} to fix first`, { errors, warnings: [] });
  return out as StoryCategory['name'];
}

export class StoryCategoryAdmin {
  constructor(
    private readonly pool: pg.Pool,
    private readonly audit: AuditService,
    private readonly cache: Cache | null,
  ) {}

  async list(): Promise<StoryCategory[]> {
    const res = await this.pool.query<StoryCategory>(`SELECT slug, name, position FROM story_categories ORDER BY position, slug`);
    return res.rows;
  }

  /** A new category, at the end of the list unless a position is given. */
  async create(slug: string, input: CategoryInput, ctx: ActionContext): Promise<StoryCategory> {
    const name = categoryName(input.name);
    const category = await inTransaction(this.pool, async (client) => {
      let res: pg.QueryResult<StoryCategory>;
      try {
        res = await client.query<StoryCategory>(
          `INSERT INTO story_categories (slug, name, position)
           VALUES ($1, $2::jsonb, COALESCE($3::int, (SELECT COALESCE(max(position), -1) + 1 FROM story_categories)))
           RETURNING slug, name, position`,
          [slug, JSON.stringify(name), input.position ?? null],
        );
      } catch (err) {
        if (pgCode(err) === PG_UNIQUE_VIOLATION) throw new AppError('SLUG_TAKEN', 409, `there is already a category “${slug}”`);
        throw err;
      }
      const created = res.rows[0]!;
      await this.audit.record(client, {
        adminId: ctx.adminId,
        action: 'story.category.create',
        targetType: 'story_category',
        targetId: slug,
        before: null,
        after: created,
        requestId: ctx.requestId ?? null,
      });
      return created;
    });
    await bustStoryLists(this.cache);
    return category;
  }

  async update(slug: string, input: CategoryInput, ctx: ActionContext): Promise<StoryCategory> {
    const name = categoryName(input.name);
    const category = await inTransaction(this.pool, async (client) => {
      const before = await client.query<StoryCategory>(`SELECT slug, name, position FROM story_categories WHERE slug = $1 FOR UPDATE`, [slug]);
      if (!before.rows[0]) throw new AppError('NOT_FOUND', 404, 'no such category');
      const res = await client.query<StoryCategory>(
        `UPDATE story_categories SET name = $2::jsonb, position = COALESCE($3::int, position) WHERE slug = $1 RETURNING slug, name, position`,
        [slug, JSON.stringify(name), input.position ?? null],
      );
      await this.audit.record(client, {
        adminId: ctx.adminId,
        action: 'story.category.update',
        targetType: 'story_category',
        targetId: slug,
        before: before.rows[0],
        after: res.rows[0]!,
        requestId: ctx.requestId ?? null,
      });
      return res.rows[0]!;
    });
    await bustStoryLists(this.cache);
    return category;
  }

  /**
   * Delete a category. One with stories is refused with their count (409 IN_USE) unless forced, when the stories are
   * left unfiled (category set to null) and must be filed again before republishing.
   */
  async delete(slug: string, force: boolean, ctx: ActionContext): Promise<{ slug: string; deleted: true; unfiled: number }> {
    const unfiled = await inTransaction(this.pool, async (client) => {
      const before = await client.query<StoryCategory>(`SELECT slug, name, position FROM story_categories WHERE slug = $1 FOR UPDATE`, [slug]);
      if (!before.rows[0]) throw new AppError('NOT_FOUND', 404, 'no such category');
      const used = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM stories WHERE category = $1`, [slug]);
      const count = used.rows[0]!.n;
      if (count > 0 && !force) throw new CategoryInUse(count);
      await client.query(`DELETE FROM story_categories WHERE slug = $1`, [slug]);
      await this.audit.record(client, {
        adminId: ctx.adminId,
        action: 'story.category.delete',
        targetType: 'story_category',
        targetId: slug,
        before: { ...before.rows[0], stories: count },
        after: null,
        reason: count > 0 ? `forced: ${count} stories left unfiled` : null,
        requestId: ctx.requestId ?? null,
      });
      return count;
    });
    await bustStoryLists(this.cache);
    return { slug, deleted: true, unfiled };
  }
}
