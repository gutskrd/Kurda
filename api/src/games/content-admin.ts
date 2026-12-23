/**
 * The learning games' own content in the admin panel, written, imported, reviewed and published like stories.
 *
 *   draft ──submit──▶ in_review ──publish──▶ published ──unpublish──▶ draft
 *     └──────────────publish──────────────────▲      any ──archive──▶ archived
 *
 * Only drafts and rows in review can be edited; a published row is unpublished first. Every change names the editor's
 * `lockVersion` (stale is 409 STALE). Only an approved row is published (409 NOT_REVIEWED; the table checks too), and a
 * content change (payload or level) resets approval.
 *
 * What may be stored is `checkGameContent` (@kurda/shared): the kind's schema, and every Kurdish text in the row's
 * variety's script. Failures are 422 INVALID with located issues.
 *
 * Importers make drafts from approved content so no Kurdish is retyped: published lesson sentences become `sentence`
 * rows, story paragraphs `passage` rows (glossary terms as the hidden words). Impostor's starter word cards are
 * published vocabulary sorted into categories by English meaning (word-categories.ts); the category name is the one new
 * Kurdish, so they are starter drafts for native review. Re-running an import adds nothing (`origin` is unique per kind
 * and variety).
 *
 * Card editors pick Kurdish from published vocabulary (`vocabulary`), and the line picker lists published lines to copy
 * into a case.
 *
 * Reviewing, publishing, unpublishing, archiving, deleting and importing are audited before and after, beside the audit
 * of every admin call.
 *
 * Riddles and proverbs (shared/src/lore.ts) live here for the workflow though they belong to no game. Their
 * translations are reviewed per language (content-translations.ts). A riddle's level always follows its difficulty
 * (`RIDDLE_LEVELS`), whatever the editor sent. Live riddles, and live proverbs, never share a slug (409 SLUG_TAKEN).
 */
import type pg from 'pg';
import {
  GAME_CONTENT_KINDS,
  GAME_LEVELS,
  LEARN_GAMES,
  RIDDLE_LEVELS,
  WHO_AM_I_REPORT_LINE,
  checkGameContent,
  contentHeadline,
  foldForDialect,
  gameOfKind,
  isLoreKind,
  lessonAudioKey,
  sentenceShape,
  splitReviewNote,
  storySentences,
  type AdminGameContent,
  type GameContentIssue,
  type GameContentKind,
  type GameContentReadiness,
  type GameContentPayload,
  type GameContentReview,
  type GameContentSource,
  type GameContentStatus,
  type GameDialect,
  type GameLevel,
  type PublishedLine,
  type RiddleContent,
} from '@kurda/shared';
import { AuditService } from '../admin/audit-service.js';
import type { Cache } from '../cache/cache.js';
import { escapeLike } from '../db/like.js';
import { AppError } from '../plugins/errors.js';
import { bustAvailability, type GameAvailabilityService } from './availability.js';
import { bustGamePools, type TrustedSources, type VocabularyWord } from './sources.js';
import { passageDrafts, sentenceDrafts, wordCardDrafts, type ContentDraft } from './content-drafts.js';
import type { GameContentTranslations } from './content-translations.js';

/** A row as the admin panel lists and edits it (@kurda/shared `AdminGameContent`). */
export type GameContentRow = AdminGameContent;

export interface GameContentFilter {
  game?: string;
  kind?: GameContentKind;
  dialect?: GameDialect;
  level?: number;
  status?: GameContentStatus;
  /** Where its review stands, or the cards that players have reported since they were last read. */
  review?: GameContentReview | 'reported';
  source?: GameContentSource;
  q?: string;
  limit?: number;
  offset?: number;
}

export interface ActionContext {
  adminId: string;
  requestId?: string | null;
}

export type Transition = 'submit' | 'publish' | 'unpublish' | 'archive';

const TRANSITIONS: Record<Transition, { from: readonly GameContentStatus[]; to: GameContentStatus }> = {
  submit: { from: ['draft'], to: 'in_review' },
  // one editor who is also the reviewer may publish a draft straight away, once it is approved
  publish: { from: ['draft', 'in_review'], to: 'published' },
  unpublish: { from: ['published'], to: 'draft' },
  archive: { from: ['draft', 'in_review', 'published'], to: 'archived' },
};

const DONE: Record<Transition, string> = { submit: 'submitted for review', publish: 'published', unpublish: 'unpublished', archive: 'archived' };

export const ADMIN_LIST_MAX = 100;

interface Row {
  id: string;
  kind: GameContentKind;
  dialect: GameDialect;
  level: number;
  payload: GameContentPayload;
  status: GameContentStatus;
  review_status: GameContentReview;
  reviewed_by: string | null;
  reviewer_username: string | null;
  reviewed_at: Date | null;
  review_note: string | null;
  source: GameContentSource;
  origin: string | null;
  lock_version: number;
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const COLUMNS = `c.id, c.kind, c.dialect, c.level, c.payload, c.status, c.review_status, c.reviewed_by, ru.username AS reviewer_username,
  c.reviewed_at, c.review_note, c.source, c.origin, c.lock_version, c.published_at, c.created_at, c.updated_at`;
const FROM = `FROM game_content c LEFT JOIN users ru ON ru.id = c.reviewed_by`;
/**
 * `c.kind IN (…)`: the kinds current games are made of, for every read of stored rows. The table still holds rows for
 * retired games; with this in the WHERE no list shows them and no id opens, changes or publishes them, so a kind
 * without a schema never reaches the checks. Literals from the shared list, never built from input.
 */
const KNOWN_KIND = `c.kind IN (${GAME_CONTENT_KINDS.map((k) => `'${k}'`).join(', ')})`;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function shape(row: Row): GameContentRow {
  const checked = checkGameContent(row.kind, row.dialect, row.payload);
  return {
    id: row.id,
    kind: row.kind,
    game: gameOfKind(row.kind)?.id ?? null,
    dialect: row.dialect,
    level: row.level,
    payload: row.payload,
    headline: checked.ok ? contentHeadline(row.kind, checked.payload) : '',
    status: row.status,
    reviewStatus: row.review_status,
    reviewedBy: row.reviewed_by ? { id: row.reviewed_by, username: row.reviewer_username } : null,
    reviewedAt: row.reviewed_at?.toISOString() ?? null,
    reviewNote: row.review_note,
    source: row.source,
    origin: row.origin,
    lockVersion: row.lock_version,
    publishedAt: row.published_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    issues: checked.ok ? [] : checked.issues,
  };
}

/** A payload in one fixed order — jsonb does not keep key order — for telling whether a save changed what a reviewer read. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

function invalid(issues: GameContentIssue[]): AppError {
  const n = issues.length;
  return new AppError('INVALID', 422, `the content has ${n} problem${n === 1 ? '' : 's'} to fix first`, { errors: issues });
}

function levelOk(level: number): boolean {
  return (GAME_LEVELS as readonly number[]).includes(level);
}

/** The level a row is stored at: the editor's, but a riddle's is its difficulty's. */
function levelFor(kind: GameContentKind, payload: GameContentPayload, level: number): number {
  return kind === 'riddle' ? RIDDLE_LEVELS[(payload as RiddleContent).difficulty] : level;
}

/** A riddle or a proverb saved under a slug a live one of its kind already has. */
function slugTaken(err: unknown): AppError | null {
  const e = err as { code?: string; constraint?: string };
  if (e?.code !== '23505' || e.constraint !== 'game_content_lore_slug') return null;
  return new AppError('SLUG_TAKEN', 409, 'another one of this kind already has this slug: choose another', { errors: [{ path: 'slug', message: 'this slug is taken' }] });
}

/**
 * A card made from a picked word (word-cards.ts) keeps the Kurdish it was copied with; non-Kurdish fields
 * (interface-language meanings, a fact, the level) stay editable.
 */
function retypedKurdish(row: Pick<Row, 'kind' | 'origin' | 'payload'>, next: GameContentPayload): GameContentIssue[] {
  if (!row.origin || row.kind !== 'identity') return [];
  const before = row.payload as { word?: string };
  const after = next as { word?: string };
  if (after.word === before.word) return [];
  return [{ path: 'word', message: 'this word was picked from approved content: make a card of another word instead of retyping it' }];
}

/** What one import added and what it found already there. */
export interface ImportResult {
  created: number;
  skipped: number;
}

/** Lines the picker lists at once. */
export const PICKED_LINES_MAX = 60;

/** The readiness view (@kurda/shared `GameContentReadiness`). */
export type Readiness = GameContentReadiness;

export class GameContentAdminService {
  private readonly audit: AuditService;

  constructor(
    private readonly pool: pg.Pool,
    private readonly sources: TrustedSources,
    private readonly availability: GameAvailabilityService,
    private readonly cache: Cache | null = null,
    /** a riddle's or a proverb's translations, sent with the row when it is opened */
    private readonly translations: GameContentTranslations | null = null,
  ) {
    this.audit = new AuditService(pool);
  }

  private async tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const out = await fn(client);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** What learners can be shown changed: every pool and availability count is read afresh. */
  private async liveChanged(): Promise<void> {
    await bustGamePools(this.cache);
    await bustAvailability(this.cache);
  }

  async list(filter: GameContentFilter = {}): Promise<{ rows: GameContentRow[]; total: number }> {
    const limit = Math.min(ADMIN_LIST_MAX, Math.max(1, filter.limit ?? 50));
    const offset = Math.max(0, filter.offset ?? 0);
    const kinds = filter.game ? (LEARN_GAMES.find((g) => g.id === filter.game)?.contentKinds ?? []) : null;
    const q = filter.q?.trim();
    const res = await this.pool.query<Row & { total: number }>(
      `SELECT ${COLUMNS}, (count(*) OVER ())::int AS total ${FROM}
        WHERE ${KNOWN_KIND} AND ($1::text[] IS NULL OR c.kind = ANY($1)) AND ($2::text IS NULL OR c.kind = $2)
          AND ($3::text IS NULL OR c.dialect = $3) AND ($4::smallint IS NULL OR c.level = $4)
          AND ($5::text IS NULL OR c.status = $5)
          AND ($6::text IS NULL OR CASE WHEN $6 = 'reported' THEN starts_with(c.review_note, $11) ELSE c.review_status = $6 END)
          AND ($7::text IS NULL OR c.source = $7) AND ($8::text IS NULL OR c.payload::text ILIKE $8)
        ORDER BY c.updated_at DESC, c.id
        LIMIT $9 OFFSET $10`,
      [
        kinds,
        filter.kind ?? null,
        filter.dialect ?? null,
        filter.level ?? null,
        filter.status ?? null,
        filter.review ?? null,
        filter.source ?? null,
        q ? `%${escapeLike(q)}%` : null,
        limit,
        offset,
        WHO_AM_I_REPORT_LINE,
      ],
    );
    return { rows: res.rows.map(shape), total: res.rows[0]?.total ?? 0 };
  }

  async get(id: string, db: Pick<pg.Pool, 'query'> = this.pool): Promise<GameContentRow | null> {
    if (!UUID_RE.test(id)) return null;
    const res = await db.query<Row>(`SELECT ${COLUMNS} ${FROM} WHERE c.id = $1 AND ${KNOWN_KIND}`, [id]);
    const row = res.rows[0];
    if (!row) return null;
    const out = shape(row);
    if (isLoreKind(row.kind) && this.translations) out.translations = await this.translations.forRow(row.id, row, db);
    return out;
  }

  async create(input: { kind: GameContentKind; dialect: GameDialect; level: number; payload: unknown }, ctx: ActionContext): Promise<GameContentRow> {
    if (!levelOk(input.level)) throw invalid([{ path: 'level', message: 'a level is 1 to 5' }]);
    const checked = checkGameContent(input.kind, input.dialect, input.payload);
    if (!checked.ok) throw invalid(checked.issues);
    const res = await this.pool
      .query<{ id: string }>(
        `INSERT INTO game_content (kind, dialect, level, payload, source, created_by, updated_by)
         VALUES ($1, $2, $3, $4::jsonb, 'admin', $5, $5) RETURNING id`,
        [input.kind, input.dialect, levelFor(input.kind, checked.payload, input.level), JSON.stringify(checked.payload), ctx.adminId],
      )
      .catch((err: unknown) => {
        throw slugTaken(err) ?? err;
      });
    return (await this.get(res.rows[0]!.id))!;
  }

  /** The row under FOR UPDATE, after the checks every change shares: 404, and 409 STALE for an older copy. */
  private async lock(db: pg.PoolClient, id: string, lockVersion: number): Promise<Row> {
    if (!UUID_RE.test(id)) throw new AppError('NOT_FOUND', 404, 'no such content');
    const res = await db.query<Row>(
      `SELECT c.*, NULL::text AS reviewer_username FROM game_content c WHERE c.id = $1 AND ${KNOWN_KIND} FOR UPDATE`,
      [id],
    );
    const row = res.rows[0];
    if (!row) throw new AppError('NOT_FOUND', 404, 'no such content');
    if (row.lock_version !== lockVersion) throw new AppError('STALE', 409, 'someone else changed this since you opened it, so reload it first');
    return row;
  }

  /** Replace a draft's (or a row in review's) payload and level. A change to approved content takes the approval away. */
  async update(id: string, input: { level: number; payload: unknown; lockVersion: number }, ctx: ActionContext): Promise<GameContentRow> {
    await this.tx(async (client) => {
      const row = await this.lock(client, id, input.lockVersion);
      if (row.status !== 'draft' && row.status !== 'in_review') {
        throw new AppError('NOT_EDITABLE', 409, row.status === 'published' ? 'unpublish it before editing it' : 'archived content cannot be edited');
      }
      if (!levelOk(input.level)) throw invalid([{ path: 'level', message: 'a level is 1 to 5' }]);
      const checked = checkGameContent(row.kind, row.dialect, input.payload);
      if (!checked.ok) throw invalid(checked.issues);
      const retyped = retypedKurdish(row, checked.payload);
      if (retyped.length > 0) throw invalid(retyped);
      const level = levelFor(row.kind, checked.payload, input.level);
      const changed = row.level !== level || canonical(row.payload) !== canonical(checked.payload);
      const reset = changed && row.review_status === 'approved';
      await client
        .query(
          `UPDATE game_content SET level = $2, payload = $3::jsonb, lock_version = lock_version + 1, updated_by = $4
                  ${reset ? `, review_status = 'unreviewed', reviewed_by = NULL, reviewed_at = NULL, review_note = NULL` : ''}
            WHERE id = $1`,
          [id, level, JSON.stringify(checked.payload), ctx.adminId],
        )
        .catch((err: unknown) => {
          throw slugTaken(err) ?? err;
        });
    });
    return (await this.get(id))!;
  }

  async transition(id: string, action: Transition, ctx: ActionContext & { lockVersion: number }): Promise<GameContentRow> {
    const rule = TRANSITIONS[action];
    const live = await this.tx(async (client) => {
      const row = await this.lock(client, id, ctx.lockVersion);
      if (!rule.from.includes(row.status)) {
        throw new AppError('BAD_STATE', 409, `content that is ${row.status.replace('_', ' ')} cannot be ${DONE[action]}`);
      }
      const publishing = rule.to === 'published';
      if (rule.to === 'in_review' || publishing) {
        const checked = checkGameContent(row.kind, row.dialect, row.payload);
        if (!checked.ok) throw invalid(checked.issues);
      }
      if (publishing && row.review_status !== 'approved') {
        throw new AppError('NOT_REVIEWED', 409, 'a reviewer has to approve this before it is published');
      }
      const after = await client.query<{ lock_version: number }>(
        `UPDATE game_content SET status = $2, lock_version = lock_version + 1, updated_by = $3
                ${publishing ? ', published_by = $3, published_at = now()' : ''}
          WHERE id = $1 RETURNING lock_version`,
        [id, rule.to, ctx.adminId],
      );
      if (action !== 'submit') {
        const state = (status: GameContentStatus, lockVersion: number) =>
          status === 'published' || row.status === 'published'
            ? { status, kind: row.kind, dialect: row.dialect, level: row.level, payload: row.payload, lockVersion }
            : { status, kind: row.kind, lockVersion };
        await this.audit.record(client, {
          adminId: ctx.adminId,
          action: `game_content.${action}`,
          targetType: 'game_content',
          targetId: id,
          before: state(row.status, row.lock_version),
          after: state(rule.to, after.rows[0]!.lock_version),
          requestId: ctx.requestId ?? null,
        });
      }
      return row.status === 'published' || publishing;
    });
    if (live) await this.liveChanged();
    return (await this.get(id))!;
  }

  /** Approve, or withdraw approval (refused while it is published: unpublish it first), with a note. */
  async review(id: string, input: { approved: boolean; note?: string | null }, ctx: ActionContext & { lockVersion: number }): Promise<GameContentRow> {
    await this.tx(async (client) => {
      const row = await this.lock(client, id, ctx.lockVersion);
      if (row.status === 'archived') throw new AppError('BAD_STATE', 409, 'archived content is not reviewed');
      if (!input.approved && row.status === 'published') throw new AppError('BAD_STATE', 409, 'unpublish it before withdrawing its approval');
      if (input.approved) {
        const checked = checkGameContent(row.kind, row.dialect, row.payload);
        if (!checked.ok) throw invalid(checked.issues);
      }
      const status: GameContentReview = input.approved ? 'approved' : 'unreviewed';
      const note = input.note?.trim() || null;
      const after = await client.query<{ lock_version: number }>(
        `UPDATE game_content SET review_status = $2, reviewed_by = $3, reviewed_at = now(), review_note = $4,
                lock_version = lock_version + 1, updated_by = $3
          WHERE id = $1 RETURNING lock_version`,
        [id, status, ctx.adminId, note],
      );
      await this.audit.record(client, {
        adminId: ctx.adminId,
        action: 'game_content.review',
        targetType: 'game_content',
        targetId: id,
        before: { reviewStatus: row.review_status, reviewNote: row.review_note, lockVersion: row.lock_version },
        after: { reviewStatus: status, reviewNote: note, lockVersion: after.rows[0]!.lock_version, payload: row.payload, level: row.level },
        requestId: ctx.requestId ?? null,
      });
    });
    return (await this.get(id))!;
  }

  /** Take the players' reports off a card found to be right. The card, its approval and an editor's own note stay. */
  async clearReports(id: string, ctx: ActionContext & { lockVersion: number }): Promise<GameContentRow> {
    await this.tx(async (client) => {
      const row = await this.lock(client, id, ctx.lockVersion);
      const { reports, note } = splitReviewNote(row.review_note);
      if (reports === null) return;
      await client.query(`UPDATE game_content SET review_note = $2, lock_version = lock_version + 1, updated_by = $3 WHERE id = $1`, [id, note, ctx.adminId]);
      await this.audit.record(client, {
        adminId: ctx.adminId,
        action: 'game_content.clear_reports',
        targetType: 'game_content',
        targetId: id,
        before: { reviewNote: row.review_note },
        after: { reviewNote: note },
        requestId: ctx.requestId ?? null,
      });
    });
    return (await this.get(id))!;
  }

  /** Delete a row that is not live (a published one is unpublished first). Audited with the whole row. */
  async delete(id: string, ctx: ActionContext & { lockVersion: number }): Promise<void> {
    await this.tx(async (client) => {
      const row = await this.lock(client, id, ctx.lockVersion);
      if (row.status === 'published') throw new AppError('BAD_STATE', 409, 'unpublish it before deleting it');
      // a riddle's or a proverb's translations go with it, and into the record with it
      const translations = isLoreKind(row.kind)
        ? (await client.query(`SELECT locale, payload, review_status FROM game_content_translations WHERE content_id = $1 ORDER BY locale`, [id])).rows
        : null;
      await client.query(`DELETE FROM game_content WHERE id = $1`, [id]);
      await this.audit.record(client, {
        adminId: ctx.adminId,
        action: 'game_content.delete',
        targetType: 'game_content',
        targetId: id,
        before: { kind: row.kind, dialect: row.dialect, level: row.level, payload: row.payload, status: row.status, origin: row.origin, ...(translations ? { translations } : {}) },
        after: null,
        requestId: ctx.requestId ?? null,
      });
    });
  }

  /**
   * Drafts made of approved Kurdish, one statement per kind; rows from a previously imported origin are skipped. A row
   * carrying new Kurdish beside the approved (a starter category's name) is a 'starter' draft.
   */
  private async insertDrafts(
    kind: GameContentKind,
    dialect: GameDialect,
    drafts: ContentDraft[],
    ctx: ActionContext,
    what: string,
    source: GameContentSource = 'admin',
  ): Promise<ImportResult> {
    if (drafts.length === 0) return { created: 0, skipped: 0 };
    return this.tx(async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO game_content (kind, dialect, level, payload, source, origin, created_by, updated_by)
         SELECT $1::text, $2::text, d.level, d.payload, $5::text, d.origin, $4::uuid, $4::uuid
           FROM jsonb_to_recordset($3::jsonb) AS d(level smallint, payload jsonb, origin text)
         ON CONFLICT (kind, dialect, origin) WHERE origin IS NOT NULL DO NOTHING
         RETURNING id`,
        [kind, dialect, JSON.stringify(drafts), ctx.adminId, source],
      );
      const created = res.rowCount ?? 0;
      await this.audit.record(client, {
        adminId: ctx.adminId,
        action: 'game_content.import',
        targetType: 'game_content',
        targetId: null,
        before: null,
        after: { kind, dialect, from: what, created, skipped: drafts.length - created },
        requestId: ctx.requestId ?? null,
      });
      return { created, skipped: drafts.length - created };
    });
  }

  /** Published lessons' sentences as `sentence` drafts (content-drafts.ts `sentenceDrafts`). */
  async importLessonSentences(dialect: GameDialect, ctx: ActionContext, limit = 500): Promise<ImportResult> {
    return this.insertDrafts('sentence', dialect, await sentenceDrafts(this.sources, dialect, limit), ctx, 'published lessons');
  }

  /** Published stories' paragraphs as `passage` drafts (content-drafts.ts `passageDrafts`). */
  async importStoryPassages(dialect: GameDialect, ctx: ActionContext, limit = 500): Promise<ImportResult> {
    return this.insertDrafts('passage', dialect, await passageDrafts(this.sources, dialect, limit), ctx, 'published stories');
  }

  /**
   * Published vocabulary of a variety (lesson word pairs and story glossary words) for a card editor to pick from,
   * searched by Kurdish (folded as the games fold) or meaning, in dictionary order.
   */
  async vocabulary(dialect: GameDialect, q?: string, limit = 30): Promise<{ words: VocabularyWord[]; total: number }> {
    const all = await this.sources.vocabulary(dialect);
    const needle = q?.trim() ?? '';
    const folded = needle ? foldForDialect(needle, dialect, true) : '';
    const lower = needle.toLowerCase();
    const found = needle
      ? all.filter(
          (w) =>
            (folded !== '' && foldForDialect(w.ku, dialect, true).includes(folded)) ||
            Object.values(w.meanings).some((m) => typeof m === 'string' && m.toLowerCase().includes(lower)),
        )
      : all;
    const sorted = [...found].sort((a, b) => a.ku.localeCompare(b.ku, dialect === 'ckb' ? 'ckb' : 'ku'));
    return { words: sorted.slice(0, Math.min(ADMIN_LIST_MAX, Math.max(1, limit))), total: found.length };
  }

  /**
   * Impostor's starter cards from published vocabulary, with the categories they are sorted into (content-drafts.ts
   * `wordCardDrafts`). All are 'starter' drafts, since category names are new Kurdish needing native review.
   */
  async importStarterWordCards(dialect: GameDialect, ctx: ActionContext, limit = 500): Promise<ImportResult> {
    const { categories, cards } = await wordCardDrafts(this.sources, dialect, limit);
    const a = await this.insertDrafts('word_category', dialect, categories, ctx, 'starter categories', 'starter');
    const b = await this.insertDrafts('word_card', dialect, cards, ctx, 'published vocabulary', 'starter');
    return { created: a.created + b.created, skipped: a.skipped + b.skipped };
  }

  /**
   * Published lines an editor may copy into a case's evidence: published conversation lines, lesson sentences and story
   * sentences in this variety, those matching `q` (Kurdish or English, folded) first by source.
   */
  async publishedLines(dialect: GameDialect, q = '', limit = PICKED_LINES_MAX): Promise<PublishedLine[]> {
    const [conversation, sentences, passages] = await Promise.all([
      this.sources.conversationLines(dialect),
      this.sources.lessonSentences(dialect),
      this.sources.storyPassages(dialect),
    ]);
    const out: PublishedLine[] = [];
    const seen = new Set<string>();
    const want = foldForDialect(q, dialect, true);
    const wantEn = q.trim().toLowerCase();
    const add = (line: PublishedLine): void => {
      const key = foldForDialect(line.ku, dialect);
      if (out.length >= limit || seen.has(key)) return;
      if (q.trim() !== '' && !foldForDialect(line.ku, dialect, true).includes(want) && !(line.en ?? '').toLowerCase().includes(wantEn)) return;
      seen.add(key);
      out.push(line);
    };
    for (const l of conversation) {
      add({ ku: l.ku, en: l.en, speaker: l.speaker, recording: l.recording || null, origin: { type: 'conversation', ref: `${l.exerciseId}:${l.index}` }, from: l.title, level: l.level });
    }
    for (const s of sentences) {
      // a conversation's lines are listed above, with who says them
      if (!s.origin.startsWith('lesson:')) continue;
      const level = sentenceShape(s.ku, s.meaning.en, dialect).level;
      add({ ku: s.ku, en: s.meaning.en, speaker: null, recording: lessonAudioKey(s.ku) || null, origin: { type: 'lesson', ref: s.origin.slice('lesson:'.length) }, from: null, level });
    }
    for (const p of passages) {
      for (const sentence of storySentences(p.text)) {
        const ku = sentence.trim();
        if (ku === '') continue;
        const level = Math.min(5, Math.max(1, p.level)) as GameLevel;
        add({ ku, en: null, speaker: null, recording: lessonAudioKey(ku) || null, origin: { type: 'story', ref: `${p.storyId}:${p.paragraph}` }, from: p.title, level });
      }
    }
    return out;
  }

  /** Readiness: what each game can be played with now, per variety, and every row's state. */
  async readiness(): Promise<Readiness> {
    const [kmr, ckb, counts] = await Promise.all([
      this.availability.forDialect('kmr'),
      this.availability.forDialect('ckb'),
      this.pool.query<{ kind: GameContentKind; dialect: GameDialect; status: GameContentStatus; review_status: GameContentReview; n: number }>(
        `SELECT c.kind, c.dialect, c.status, c.review_status, count(*)::int AS n FROM game_content c
          WHERE ${KNOWN_KIND} GROUP BY 1, 2, 3, 4 ORDER BY 1, 2, 3, 4`,
      ),
    ]);
    return {
      availability: [kmr, ckb],
      counts: counts.rows.map((r) => ({ kind: r.kind, dialect: r.dialect, status: r.status, reviewStatus: r.review_status, n: r.n })),
    };
  }
}
