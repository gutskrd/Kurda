import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Readable } from 'node:stream';
import type { AppConfig } from '../config/env.js';

/** Only formats the product actually uses; anything else is rejected. */
export const ALLOWED_CONTENT_TYPES: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  // what a browser's MediaRecorder produces on Chrome and Firefox
  'audio/webm': 'webm',
  // The audio studio's recordings of letters and lesson sentences, a few seconds each.
  'audio/wav': 'wav',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  // GDPR data exports, served only through signed GETs, never the CDN.
  'application/json': 'json',
};

/** Content-hashed keys make objects immutable — same bytes, same key. */
export function mediaKey(kind: string, sha256Hex: string, contentType: string): string {
  const ext = ALLOWED_CONTENT_TYPES[contentType];
  if (!ext) throw new Error(`unsupported content type: ${contentType}`);
  if (!/^[a-f0-9]{64}$/.test(sha256Hex)) throw new Error('sha256 must be 64 lowercase hex chars');
  if (!/^[a-z-]{2,32}$/.test(kind)) throw new Error('kind must be a short lowercase slug');
  return `${kind}/${sha256Hex}.${ext}`;
}

/** The kind of picture that has a small copy beside it (small-picture.ts): a post's. */
export const SMALL_KIND = 'image-post';

const SMALL_END = '-small.webp';

/** The key of a picture's small copy; null for what has none. */
export function smallKey(key: string): string | null {
  return key.startsWith(`${SMALL_KIND}/`) && key.endsWith('.webp') && !key.endsWith(SMALL_END) ? key.slice(0, -'.webp'.length) + SMALL_END : null;
}

/** Where a picture's small copy is served from, by the caller's own way to an address. */
export function smallUrl(key: string, publicUrl: (key: string) => string | null): string | null {
  const small = smallKey(key);
  return small && publicUrl(small);
}

/** Everything the public bucket holds under a key. A small copy goes first, so a removal that fails half way still finds the picture to try again. */
export function publicKeys(key: string): string[] {
  const small = smallKey(key);
  return small ? [small, key] : [key];
}

export const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

/** What an object nobody but its owner (or a moderator) may fetch is stored with. */
export const PRIVATE_CACHE_CONTROL = 'private, no-store, max-age=0';

/**
 * Private files by key prefix: moderation evidence (`quarantine/…`) and data exports (`user-export/…`). With a private
 * bucket they live there, and these prefixes are moved out of the public bucket when one is first configured
 * (`movePrivateFiles`).
 */
export const PRIVATE_PREFIXES = ['quarantine/', 'user-export/', 'chat-voice/'] as const;

const isPrivateKey = (key: string): boolean => PRIVATE_PREFIXES.some((prefix) => key.startsWith(prefix));

/**
 * Private buckets that refused a write at start-up (`checkPrivateBucket`), shared by every storage in the process,
 * since jobs build their own and an export must not go to a bucket known to refuse writes.
 */
const refusedPrivateBuckets = new Set<string>();

/** How a private file is handed over: under this name, as this type. */
export interface PrivateDownload {
  filename: string;
  contentType: string;
}

/** `attachment; filename="…"` for a name the server chose, kept to characters every browser reads alike. */
export function attachmentDisposition(filename: string): string {
  return `attachment; filename="${filename.replace(/[^\w.-]/g, '_')}"`;
}

/**
 * No private bucket takes writes, so a personal file is not kept at all: an export is never written to the public
 * bucket, which the CDN serves to anyone with the address.
 */
export class PrivateStorageUnavailable extends Error {
  constructor() {
    super('no private bucket takes writes (S3_EVIDENCE_BUCKET), and a data export is never written to the public bucket');
    this.name = 'PrivateStorageUnavailable';
  }
}

/** Asks the CDN in front of the public bucket to forget URLs; true when accepted. Otherwise a deleted object is served for its year-long cache. */
export type CdnPurge = (urls: string[]) => Promise<boolean>;

export interface MediaStorageOptions {
  /**
   * A non-public bucket for moderation evidence and data exports (PRIVATE_PREFIXES). Without one, evidence goes to
   * unguessable `private, no-store` keys in the public bucket, and no data export is made (`putPrivate`).
   */
  evidenceBucket?: string;
  purge?: CdnPurge;
  /** signs links to upload with: the same account without the checksum of an empty body, which the file sent later would not match */
  uploadSigner?: S3Client;
}

export class MediaStorage {
  constructor(
    private readonly s3: S3Client,
    private readonly bucket: string,
    private readonly cdnBaseUrl: string,
    private readonly options: MediaStorageOptions = {},
  ) {}

  /** Where private files go: the private bucket, or the public one when there is none or it refused writes. */
  private get privateBucket(): string {
    const own = this.options.evidenceBucket;
    return own && !refusedPrivateBuckets.has(own) ? own : this.bucket;
  }

  /** Whether private files have their own bucket (older ones may still be in the public one). */
  get hasPrivateBucket(): boolean {
    return this.privateBucket !== this.bucket;
  }

  private async inBucket(bucket: string, key: string): Promise<boolean> {
    try {
      await this.s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }

  /** The bucket a private file is in: the private one, or the public one for a file kept before there was one and not yet moved. */
  private async bucketOfPrivate(key: string): Promise<string> {
    if (!this.hasPrivateBucket || (await this.inBucket(this.privateBucket, key))) return this.privateBucket;
    return (await this.inBucket(this.bucket, key)) ? this.bucket : this.privateBucket;
  }

  publicUrl(key: string): string {
    return `${this.cdnBaseUrl}/${key}`;
  }

  /**
   * Short-lived signed GET for a private file (a data export), wherever it is kept. With `download`, the link answers
   * with that file name as an attachment and that type, signed into the link, so every browser saves the file rather
   * than showing it, whatever the object was stored with.
   */
  async createPrivateDownloadUrl(key: string, opts: { download?: PrivateDownload; expiresInSeconds?: number } = {}): Promise<string> {
    const { download, expiresInSeconds = 900 } = opts;
    const command = new GetObjectCommand({
      Bucket: await this.bucketOfPrivate(key),
      Key: key,
      ...(download ? { ResponseContentDisposition: attachmentDisposition(download.filename), ResponseContentType: download.contentType } : {}),
    });
    return getSignedUrl(this.s3, command, { expiresIn: expiresInSeconds });
  }

  /** Short-lived signed GET for an object in the public bucket (a case's media, read by a moderator). */
  async createDownloadUrl(key: string, expiresInSeconds = 900): Promise<string> {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: expiresInSeconds,
    });
  }

  /** Object metadata for verification/tooling; null when absent. */
  async headMetadata(key: string): Promise<{ cacheControl?: string; contentType?: string } | null> {
    try {
      const head = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { cacheControl: head.CacheControl, contentType: head.ContentType };
    } catch {
      return null;
    }
  }

  /** An object's bytes as they stream from the bucket, with its stored type; null when absent. `signal` stops the read. */
  async read(
    key: string,
    signal?: AbortSignal,
  ): Promise<{ body: Readable; contentType?: string; contentLength?: number } | null> {
    try {
      const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }), { abortSignal: signal });
      if (!res.Body) return null;
      return { body: res.Body as Readable, contentType: res.ContentType, contentLength: res.ContentLength };
    } catch (err) {
      const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) return null;
      throw err;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }

  /** Deletes an object, and a picture's small copy with it. */
  async delete(key: string): Promise<void> {
    for (const Key of publicKeys(key)) await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key }));
    // A data export is in the private bucket, or here if kept before there was one; deleting a missing key is no error,
    // so both are asked.
    if (this.hasPrivateBucket && isPrivateKey(key)) {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.privateBucket, Key: key }));
    }
  }

  /**
   * Stores an object the server has checked, under the type the server decided. A client cannot write to the public
   * bucket itself: everything in it comes through the api and these checks.
   */
  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        ContentLength: body.length,
        CacheControl: IMMUTABLE_CACHE_CONTROL,
      }),
    );
  }

  /**
   * Stores a file that belongs to one person and must never be cached as public, such as a data export holding their
   * account, sessions and identities. Written `private, no-store` and only to the private bucket; with none, or one that
   * refused a write, it is not stored at all (PrivateStorageUnavailable), since an unguessable public key is still
   * readable by anyone with the address and would make the short-lived signed link meaningless.
   */
  async putPrivate(key: string, body: Buffer, contentType: string): Promise<void> {
    if (!this.hasPrivateBucket) throw new PrivateStorageUnavailable();
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.privateBucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        ContentLength: body.length,
        CacheControl: PRIVATE_CACHE_CONTROL,
      }),
    );
  }

  // ---- evidence moderation keeps off the public bucket ------------------------

  /** Copies a public object to `target` in evidence storage, private and uncached; the caller deletes the original only after success. */
  async copyToEvidence(key: string, target: string, contentType?: string): Promise<void> {
    await this.s3.send(
      new CopyObjectCommand({
        Bucket: this.privateBucket,
        Key: target,
        // keys are `kind/<sha256>.ext` (mediaKey), nothing that needs escaping
        CopySource: `${this.bucket}/${key}`,
        MetadataDirective: 'REPLACE',
        CacheControl: PRIVATE_CACHE_CONTROL,
        ...(contentType ? { ContentType: contentType } : {}),
      }),
    );
  }

  /**
   * Stores a picture nobody but its owner and a moderator may see yet (held for a person, or refused) straight to
   * evidence storage, never to the public bucket: the private bucket, or an unguessable `private, no-store` key in the
   * public one without it.
   */
  async putEvidence(target: string, body: Buffer, contentType: string): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.privateBucket,
        Key: target,
        Body: body,
        ContentType: contentType,
        ContentLength: body.length,
        CacheControl: PRIVATE_CACHE_CONTROL,
      }),
    );
  }

  /** Copies a private picture a person approved to its public key, cached like any upload; the caller deletes the private copy after. */
  async publishFromEvidence(target: string, key: string, contentType: string): Promise<void> {
    await this.s3.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        Key: key,
        CopySource: `${await this.bucketOfPrivate(target)}/${target}`,
        MetadataDirective: 'REPLACE',
        CacheControl: IMMUTABLE_CACHE_CONTROL,
        ContentType: contentType,
      }),
    );
  }

  /** A private picture's bytes (a held one checked again); null when absent. */
  async readEvidence(target: string): Promise<Buffer | null> {
    try {
      const res = await this.s3.send(new GetObjectCommand({ Bucket: await this.bucketOfPrivate(target), Key: target }));
      if (!res.Body) return null;
      return Buffer.from(await res.Body.transformToByteArray());
    } catch (err) {
      const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) return null;
      throw err;
    }
  }

  /**
   * A link a phone puts one private file at itself, saving its way through the server. Type and length are part of the
   * signature, and it works only while nothing is there yet, so what the server has checked cannot be swapped after.
   */
  async createPrivateUploadUrl(target: string, file: { contentType: string; bytes: number; expiresInSeconds: number }): Promise<{ url: string; headers: Record<string, string> }> {
    const command = new PutObjectCommand({ Bucket: this.privateBucket, Key: target, ContentType: file.contentType, ContentLength: file.bytes, IfNoneMatch: '*' });
    const signed = new Set(['content-type', 'content-length', 'if-none-match']);
    const url = await getSignedUrl(this.options.uploadSigner ?? this.s3, command, { expiresIn: file.expiresInSeconds, signableHeaders: signed, unhoistableHeaders: signed });
    return { url, headers: { 'content-type': file.contentType, 'if-none-match': '*' } };
  }

  /** A short-lived link to listen to a voice message: signed here, without asking the bucket anything, since a chat plays many. */
  async createVoiceUrl(target: string, expiresInSeconds: number): Promise<string> {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.privateBucket, Key: target }), { expiresIn: expiresInSeconds });
  }

  /** Deletes many private files in one request, up to a thousand; throws when any stays. */
  async deletePrivate(targets: readonly string[]): Promise<void> {
    if (targets.length === 0) return;
    const gone = await this.s3.send(new DeleteObjectsCommand({ Bucket: this.privateBucket, Delete: { Objects: targets.map((Key) => ({ Key })), Quiet: true } }));
    if (gone.Errors?.length) throw new Error(`${gone.Errors.length} private files could not be deleted: ${gone.Errors[0]!.Code}`);
  }

  async evidenceExists(target: string): Promise<boolean> {
    if (await this.inBucket(this.privateBucket, target)) return true;
    // Kept before there was a private bucket, and not moved yet.
    return this.hasPrivateBucket && this.inBucket(this.bucket, target);
  }

  /** A short-lived signed GET for a piece of evidence (the case view's media). */
  async createEvidenceDownloadUrl(target: string, expiresInSeconds = 300): Promise<string> {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: await this.bucketOfPrivate(target), Key: target }), {
      expiresIn: expiresInSeconds,
    });
  }

  async deleteEvidence(target: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.privateBucket, Key: target }));
    if (this.hasPrivateBucket) await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: target }));
  }

  // ---- the private bucket, once there is one ---------------------------------

  /**
   * Whether the private bucket accepts a write and a delete with these credentials; a token scoped to the public bucket
   * would refuse, and evidence could not leave the public bucket. Checked once at start-up (`preparePrivateStorage`) so
   * a missing grant shows in the log. Null without a private bucket.
   */
  async checkPrivateBucket(): Promise<{ ok: true } | { ok: false; error: string } | null> {
    const own = this.options.evidenceBucket;
    if (!own || own === this.bucket) return null;
    const key = 'quarantine/.write-check';
    try {
      await this.s3.send(
        new PutObjectCommand({ Bucket: own, Key: key, Body: Buffer.from('ok'), ContentType: 'text/plain', CacheControl: PRIVATE_CACHE_CONTROL }),
      );
      await this.s3.send(new DeleteObjectCommand({ Bucket: own, Key: key }));
      refusedPrivateBuckets.delete(own);
      return { ok: true };
    } catch (err) {
      const e = err as { name?: string; message?: string };
      // Until the next start, evidence is kept as without a private bucket, and data exports are refused.
      refusedPrivateBuckets.add(own);
      return { ok: false, error: e.name ?? e.message ?? 'unknown error' };
    }
  }

  /**
   * Moves private files kept in the public bucket before there was a private one (PRIVATE_PREFIXES): copied, deleted
   * from the public bucket, then purged from the CDN, since old exports carried a year-long cache directive. A failure
   * stays where it was and is retried at the next start.
   */
  async movePrivateFiles(): Promise<{ moved: number; failed: number }> {
    let moved = 0;
    let failed = 0;
    if (!this.hasPrivateBucket) return { moved, failed };
    const done: string[] = [];
    for (const prefix of PRIVATE_PREFIXES) {
      let token: string | undefined;
      do {
        const page = await this.s3.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix, ContinuationToken: token }));
        for (const item of page.Contents ?? []) {
          if (!item.Key) continue;
          try {
            await this.s3.send(
              new CopyObjectCommand({
                Bucket: this.privateBucket,
                Key: item.Key,
                CopySource: `${this.bucket}/${item.Key}`,
                MetadataDirective: 'REPLACE',
                CacheControl: PRIVATE_CACHE_CONTROL,
              }),
            );
            await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: item.Key }));
            done.push(item.Key);
            moved++;
          } catch {
            failed++;
          }
        }
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (token);
    }
    if (done.length > 0) await this.purgePublic(done);
    return { moved, failed };
  }

  /**
   * Ask the CDN to drop these keys' public URLs, their small copies' with them, `PURGE_BATCH` at a time since it refuses
   * longer lists; true only when every batch went. Null when no purge is configured.
   */
  async purgePublic(keys: string[]): Promise<boolean | null> {
    const purge = this.options.purge;
    if (!purge || keys.length === 0) return null;
    const urls = keys.flatMap(publicKeys).map((k) => this.publicUrl(k));
    let ok = true;
    for (let i = 0; i < urls.length; i += PURGE_BATCH) {
      // one refused batch never keeps the others from going
      ok = (await purge(urls.slice(i, i + PURGE_BATCH)).catch(() => false)) && ok;
    }
    return ok;
  }
}

/** The most URLs one purge request may name. */
export const PURGE_BATCH = 30;

/** Purge by URL for a bucket served through a Cloudflare zone; the token needs only the zone's Cache Purge permission. */
export function cloudflarePurge(zoneId: string, apiToken: string, fetchFn: typeof fetch = fetch): CdnPurge {
  return async (urls) => {
    const res = await fetchFn(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/purge_cache`, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ files: urls }),
    });
    return res.ok;
  };
}

/**
 * At start-up with a private bucket: checks it accepts writes, then moves private files out of the public bucket.
 * Neither delays the start; a refusal keeps evidence where it went before and refuses exports until a later start
 * finds the bucket writable.
 */
export async function preparePrivateStorage(
  storage: MediaStorage,
  log: { info: (obj: object, msg: string) => void; error: (obj: object, msg: string) => void },
): Promise<void> {
  const check = await storage.checkPrivateBucket();
  if (!check) return;
  if (!check.ok) {
    log.error(
      { error: check.error },
      'private storage refused a write: evidence stays in the public bucket under unguessable keys, and data exports are refused, until the token can write to S3_EVIDENCE_BUCKET',
    );
    return;
  }
  try {
    const result = await storage.movePrivateFiles();
    log.info(result, 'private storage ready: private files are kept in the private bucket');
  } catch (err) {
    log.error({ err }, 'private storage could not list the public bucket to move older private files; they are still found where they are');
  }
}

export function createStorage(config: AppConfig): MediaStorage | null {
  if (!config.S3_BUCKET || !config.S3_ACCESS_KEY_ID || !config.S3_SECRET_ACCESS_KEY) {
    return null;
  }
  const account = {
    region: config.S3_REGION,
    endpoint: config.S3_ENDPOINT,
    // path-style is required by MinIO and harmless elsewhere
    forcePathStyle: Boolean(config.S3_ENDPOINT),
    credentials: {
      accessKeyId: config.S3_ACCESS_KEY_ID,
      secretAccessKey: config.S3_SECRET_ACCESS_KEY,
    },
  };
  const s3 = new S3Client(account);
  const cdn =
    config.CDN_BASE_URL ??
    (config.S3_ENDPOINT
      ? `${config.S3_ENDPOINT.replace(/\/$/, '')}/${config.S3_BUCKET}`
      : `https://${config.S3_BUCKET}.s3.${config.S3_REGION}.amazonaws.com`);
  return new MediaStorage(s3, config.S3_BUCKET, cdn.replace(/\/$/, ''), {
    evidenceBucket: config.S3_EVIDENCE_BUCKET,
    uploadSigner: new S3Client({ ...account, requestChecksumCalculation: 'WHEN_REQUIRED' }),
    purge:
      config.CDN_PURGE_ZONE_ID && config.CDN_PURGE_API_TOKEN
        ? cloudflarePurge(config.CDN_PURGE_ZONE_ID, config.CDN_PURGE_API_TOKEN)
        : undefined,
  });
}
