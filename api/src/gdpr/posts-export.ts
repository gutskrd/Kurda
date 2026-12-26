import type pg from 'pg';
import { inOneRun, type LetterDecor, type RojMark } from '@kurda/shared';
import { markSql } from '../social/post-reactions.js';

/** A written post in someone's data export. */
export interface ExportedPost {
  id: string;
  type: string;
  title: string | null;
  /** every page's words, one after another */
  body: string;
  status: string;
  language: string;
  meme: boolean;
  sourceCredit: string | null;
  /** the narration, when there is one */
  audioUrl: string | null;
  pictures: Array<{ url: string | null; altText: string | null }>;
  /** the paper, face, drawing and notes it is written with; null on plain paper */
  decor: LetterDecor | null;
  /** who could reply to and quote it */
  replyRule: string;
  /** the post it quotes, by id, while that post still exists */
  quoteOf: string | null;
  /** what it is about, as its writer said */
  tags: string[];
  /** its poll's choices and closing time, without who voted for what */
  poll: { choices: string[]; endsAt: string } | null;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
}

/** A picture post (the kind made before written posts took pictures) in an export. */
export interface ExportedPicturePost {
  id: string;
  url: string | null;
  caption: string | null;
  category: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Everything someone posted, for their data export: written posts with their pictures and older picture posts,
 * drafts and removed ones included. Pictures are links, since the export is a document.
 */
export async function exportPosts(
  executor: Pick<pg.Pool, 'query'>,
  userId: string,
  publicUrl: (key: string) => string | null,
): Promise<{ written: ExportedPost[]; pictures: ExportedPicturePost[] }> {
  const written = await executor.query<{
    id: string; type: string; title: string | null; body: string; status: string; language: string;
    is_meme: boolean; source_credit: string | null; audio_media_id: string | null; decor: LetterDecor | null;
    created_at: Date; updated_at: Date; published_at: Date | null;
    pictures: Array<{ key: string; alt: string | null }>;
    reply_rule: string; quote_of: string | null; tags: string[]; poll: { choices: string[]; endsAt: string } | null;
  }>(
    `SELECT p.id, p.type, p.title, p.body, p.status, p.language, p.is_meme, p.source_credit, p.audio_media_id, p.decor,
            p.created_at, p.updated_at, p.published_at, p.reply_rule, p.quote_of, p.tags,
            (SELECT json_build_object('choices', pp.choices, 'endsAt', pp.ends_at) FROM post_polls pp WHERE pp.post_id = p.id) AS poll,
            COALESCE((SELECT json_agg(json_build_object('key', m.media_key, 'alt', m.alt_text) ORDER BY m.position)
                        FROM library_post_media m WHERE m.post_id = p.id), '[]'::json) AS pictures
       FROM library_posts p WHERE p.author_id = $1 ORDER BY p.created_at`,
    [userId],
  );
  const pictures = await executor.query<{
    id: string; image_media_id: string; caption: string | null; category: string; status: string;
    created_at: Date; updated_at: Date;
  }>(
    `SELECT id, image_media_id, caption, category, status, created_at, updated_at
       FROM image_posts WHERE author_id = $1 ORDER BY created_at`,
    [userId],
  );
  return {
    written: written.rows.map((r) => ({
      id: r.id, type: r.type, title: r.title, body: inOneRun(r.body), status: r.status, language: r.language,
      meme: r.is_meme, sourceCredit: r.source_credit,
      audioUrl: r.audio_media_id ? publicUrl(r.audio_media_id) : null,
      pictures: r.pictures.map((m) => ({ url: publicUrl(m.key), altText: m.alt })),
      decor: r.decor ?? null,
      replyRule: r.reply_rule, quoteOf: r.quote_of, tags: r.tags, poll: r.poll ?? null,
      createdAt: r.created_at, updatedAt: r.updated_at, publishedAt: r.published_at,
    })),
    pictures: pictures.rows.map((r) => ({
      id: r.id, url: publicUrl(r.image_media_id), caption: r.caption, category: r.category, status: r.status,
      createdAt: r.created_at, updatedAt: r.updated_at,
    })),
  };
}

/** A post someone reacted to, saved or reposted. */
export interface ExportedMark {
  post: string;
  kind: 'reaction' | 'saved' | 'repost';
  /** which reaction; the face behind it is among their faces */
  reaction: RojMark | null;
  at: Date;
}

/** Every post someone reacted to, saved or reposted, for their data export: the posts by id, since they are other people's. */
export async function exportMarks(executor: Pick<pg.Pool, 'query'>, userId: string): Promise<ExportedMark[]> {
  const res = await executor.query<ExportedMark>(
    `SELECT e.target_id AS post, CASE e.kind WHEN 'like' THEN 'reaction' WHEN 'bookmark' THEN 'saved' ELSE e.kind END AS kind,
            CASE WHEN e.kind = 'like' THEN ${markSql('e')} END AS reaction, e.created_at AS at
       FROM post_engagements e WHERE e.user_id = $1 ORDER BY e.created_at, e.target_id`,
    [userId],
  );
  return res.rows;
}
