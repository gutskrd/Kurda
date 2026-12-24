import { randomUUID } from 'node:crypto';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import type pg from 'pg';
import type { RojGround, RojKind, RojLayers, RojWho } from '@kurda/shared';
import { issueAccessToken } from '../auth/tokens.js';
import type { AppConfig } from '../config/env.js';
import { evidenceObjectKey } from '../moderation/pseudonym.js';
import { memoryStorage, seedPictureUpload } from './media.js';

/**
 * People and their Roj for the Roj suites, written straight to the tables with a token each, for what is only a
 * precondition: a Roj of three days ago, a picture a person is still checking. What a suite tests goes through the routes.
 */
export interface RojPersonRef {
  id: string;
  username: string;
  token: string;
}

export const NO_WORDS: RojLayers = { texts: [], stickers: [], word: null };

/** Layers with one text, as the app sends them. */
export const saying = (text: string): RojLayers => ({
  texts: [{ text, x: 500, y: 800, size: 90, turn: 0, font: 'clean', ink: 'white', plate: false }],
  stickers: [],
  word: null,
});

export function rojKit(app: () => FastifyInstance, pool: () => pg.Pool, config: AppConfig, prefix: string, net: number) {
  const suffix = Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 5);
  const storage = Object.assign(memoryStorage(), { purged: [] as string[] });
  storage.purgePublic = async (keys: string[]) => {
    storage.purged.push(...keys);
    return true;
  };
  const ids: string[] = [];
  let seq = 0;
  const ip = (): string => {
    seq++;
    return `10.${net}.${Math.floor(seq / 250) % 250}.${(seq % 250) + 1}`;
  };

  /** An established adult, unless `years` or `newAccount` says otherwise. */
  async function person(tag: string, opts: { years?: number; newAccount?: boolean } = {}): Promise<RojPersonRef> {
    const username = `${prefix}${tag}${suffix}`.slice(0, 30);
    const r = await pool().query<{ id: string }>(
      `INSERT INTO users (email, username, birth_year, birth_month, email_verified_at, created_at) VALUES ($1, $2, $3, 1, now(), now() - $4::interval) RETURNING id`,
      [`${username}@it.kurda.app`, username, new Date().getUTCFullYear() - (opts.years ?? 30) - 1, opts.newAccount ? '0 days' : '60 days'],
    );
    const id = r.rows[0]!.id;
    ids.push(id);
    return { id, username, token: await issueAccessToken(config, { sub: id, ver: 0 }) };
  }

  const call = (
    who: Pick<RojPersonRef, 'token'>,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    payload?: unknown,
  ): Promise<LightMyRequestResponse> =>
    app().inject({ method, url, payload: payload as object | undefined, headers: { authorization: `Bearer ${who.token}` }, remoteAddress: ip() });

  /** A post picture of `owner`'s in the bucket; one held for a person has its bytes in private storage alone. */
  async function picture(owner: Pick<RojPersonRef, 'id'>, state: 'cleared' | 'held' = 'cleared'): Promise<string> {
    const key = `image-post/${owner.id}/${prefix}${suffix}${++seq}.webp`;
    await seedPictureUpload(pool(), key, owner.id);
    if (state === 'held') {
      storage.evidence.set(evidenceObjectKey(key), Buffer.from('held'));
      await pool().query(`UPDATE media_uploads SET scan_status = 'held', private_key = $2 WHERE key = $1`, [key, evidenceObjectKey(key)]);
    } else {
      storage.objects.set(key, Buffer.from('picture'));
    }
    return key;
  }

  /** A Roj as sharing it `ageHours` ago left it, over after the day unless `status` or the pictures say more. */
  async function shared(
    author: Pick<RojPersonRef, 'id'>,
    opts: { kind?: RojKind; ageHours?: number; layers?: RojLayers; pictures?: string[]; ground?: RojGround; status?: string; who?: RojWho } = {},
  ): Promise<string> {
    const kind = opts.kind ?? (opts.pictures ? (opts.pictures.length > 1 ? 'rubiru' : 'photo') : 'words');
    const id = randomUUID();
    const pictures = opts.pictures ?? [];
    await pool().query(
      `INSERT INTO roj_items (id, author_id, kind, picture_key, face_key, ground, layers, status, audience, answers, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $10, $11, now() - make_interval(secs => $9::float8 * 3600), now() - make_interval(secs => $9::float8 * 3600) + interval '24 hours')`,
      [id, author.id, kind, pictures[0] ?? null, pictures[1] ?? null, kind === 'words' ? (opts.ground ?? 'tea') : null,
        JSON.stringify(opts.layers ?? (kind === 'words' ? saying('Roj baş') : NO_WORDS)), opts.status ?? 'published', opts.ageHours ?? 1,
        opts.who?.audience ?? 'friends', opts.who?.answers ?? 'friends'],
    );
    if (pictures.length > 0) await pool().query(`UPDATE media_uploads SET confirmed_at = now() WHERE key = ANY($1::text[])`, [pictures]);
    return id;
  }

  const upload = async (key: string) =>
    (
      await pool().query<{ scan_status: string; private_key: string | null; confirmed: boolean; publish_state: string | null }>(
        `SELECT scan_status, private_key, confirmed_at IS NOT NULL AS confirmed, publish_state FROM media_uploads WHERE key = $1`,
        [key],
      )
    ).rows[0];

  async function clean(): Promise<void> {
    const mine = [ids];
    const keys = (await pool().query<{ key: string }>(`SELECT key FROM media_uploads WHERE uploader_id = ANY($1::uuid[])`, mine)).rows.map((r) => r.key);
    await pool().query(`DELETE FROM moderation_flags WHERE author_id = ANY($1::uuid[])`, mine);
    await pool().query(`DELETE FROM reports WHERE reporter_id = ANY($1::uuid[]) OR subject_user_id = ANY($1::uuid[])`, mine);
    await pool().query(`DELETE FROM moderation_cases WHERE subject_user_id = ANY($1::uuid[])`, mine);
    await pool().query(`DELETE FROM image_scans WHERE media_key = ANY($1::text[])`, [keys]);
    await pool().query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, mine);
    await pool().query(`DELETE FROM media_uploads WHERE key = ANY($1::text[])`, [keys]);
  }

  return { suffix, storage, ids, ip, person, call, picture, shared, upload, clean };
}
