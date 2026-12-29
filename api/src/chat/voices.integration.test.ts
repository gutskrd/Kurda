/** Voice messages in a chat and in a group, against real Postgres with a bucket in memory. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { CHAT_VOICE_KEPT_DAYS, MODERATED_MESSAGE_BODY, type ChatVoiceUpload } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { exportMessages } from '../gdpr/messages-export.js';
import { GroupService } from '../groups/service.js';
import { sweepChatVoices } from '../media/voiceSweep.js';
import { removeContent, restoreContent } from '../moderation/content-removal.js';
import type { CaseSourceRow } from '../moderation/sources.js';
import { m4a } from '../test/audio-files.js';
import { seatInGroup } from '../test/groups.js';
import { linkParent } from '../test/parental.js';
import { rojKit, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;
const BARS = '0123456789'.repeat(4);

describe.skipIf(!DATABASE_URL)('voice messages (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'vce', 235);
  const { call, person, storage } = kit;
  let rojda: RojPersonRef, azad: RojPersonRef;
  let seed = 9000;

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', storage);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    rojda = await person('rojda');
    azad = await person('azad');
    await befriend(pool, rojda.id, azad.id);
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM groups WHERE owner_id = ANY(SELECT id FROM users WHERE username LIKE 'vce%')`).catch(() => undefined);
    await kit.clean();
    await pool.end();
    await app.close();
  });

  const key = (id: string) => `chat-voice/${id}`;
  const upload = (id: string) => pool.query<{ confirmed: boolean; kept: boolean; sound_ms: number | null }>(`SELECT confirmed_at IS NOT NULL AS confirmed, preserve_evidence AS kept, sound_ms FROM media_uploads WHERE key = $1`, [key(id)]).then((r) => r.rows[0]);
  const messages = async (who: RojPersonRef, other: RojPersonRef) => (await call(who, 'GET', `/chat/${other.id}/messages`)).json().messages as Array<Record<string, unknown>>;

  /** What the phone does before a voice message: asks for a place and puts the recording there. */
  async function recorded(who: RojPersonRef, bytes = m4a({ seconds: 4, seed: seed++ })): Promise<string> {
    const started = await call(who, 'POST', '/chat/voices', { type: 'audio/mp4', bytes: bytes.length, bars: BARS });
    expect(started.statusCode, started.body).toBe(201);
    const { id } = started.json() as ChatVoiceUpload;
    storage.evidence.set(key(id), bytes);
    return id;
  }
  async function said(who: RojPersonRef, to: RojPersonRef): Promise<{ id: string; voice: string }> {
    const voice = await recorded(who);
    const sent = await call(who, 'POST', `/chat/${to.id}/messages`, { voice });
    expect(sent.statusCode, sent.body).toBeLessThan(300);
    return { id: sent.json().id as string, voice };
  }
  const listen = (who: RojPersonRef, other: RojPersonRef, message: string) => call(who, 'GET', `/chat/${other.id}/messages/${message}/voice`);

  describe('in a chat', () => {
    it('is put straight into private storage, read back once and heard by the other person', async () => {
      const bytes = m4a({ seconds: 4, seed: seed++ });
      const started = await call(rojda, 'POST', '/chat/voices', { type: 'audio/mp4', bytes: bytes.length, bars: BARS });
      const { id, upload: to } = started.json() as ChatVoiceUpload;
      expect(to?.url).toBe(`https://signed.test/upload/${key(id)}`);
      storage.evidence.set(key(id), bytes);
      const sent = await call(rojda, 'POST', `/chat/${azad.id}/messages`, { voice: id });
      expect(sent.statusCode, sent.body).toBeLessThan(300);
      expect(sent.json()).toMatchObject({ kind: 'voice', body: null, voice: { bars: BARS } });
      expect(sent.json().voice.ms).toBeGreaterThan(3000);
      expect(sent.json().voice).not.toHaveProperty('gone');
      expect(await upload(id)).toMatchObject({ confirmed: true });
      expect(storage.objects.has(key(id))).toBe(false);

      expect((await messages(azad, rojda)).find((m) => m.id === sent.json().id)).toMatchObject({ kind: 'voice', body: null, voice: sent.json().voice });
      const list = (await call(azad, 'GET', '/chat/conversations')).json().conversations as Array<Record<string, unknown>>;
      expect(list.find((c) => c.userId === rojda.id)).toMatchObject({ lastKind: 'voice', lastMessage: 'Voice message' });
      const link = await listen(azad, rojda, sent.json().id);
      expect(link.json()).toEqual({ url: `https://signed.test/voice/${key(id)}?ttl=900` });
      expect((await listen(rojda, azad, sent.json().id)).statusCode).toBe(200);
    });

    it('takes the bytes itself from a phone that cannot reach storage', async () => {
      const bytes = m4a({ seconds: 2, seed: seed++ });
      const { id } = (await call(rojda, 'POST', '/chat/voices', { type: 'audio/mp4', bytes: bytes.length, bars: '' })).json() as ChatVoiceUpload;
      const put = (who: RojPersonRef, type = 'audio/mp4') =>
        app.inject({ method: 'PUT', url: `/chat/voices/${id}`, payload: bytes, headers: { authorization: `Bearer ${who.token}`, 'content-type': type } });
      expect((await put(azad)).statusCode).toBe(404);
      const own = await put(rojda);
      expect(own.statusCode, own.body).toBe(200);
      expect((await call(rojda, 'POST', `/chat/${azad.id}/messages`, { voice: id })).statusCode).toBeLessThan(300);
      // sent, so nothing can be put in its place
      expect((await put(rojda)).statusCode).toBe(404);
    });

    it('is refused before it arrives, from somebody else, twice, and when it is no recording', async () => {
      const { id } = (await call(rojda, 'POST', '/chat/voices', { type: 'audio/mp4', bytes: 900, bars: '' })).json() as ChatVoiceUpload;
      const send = (who: RojPersonRef, to: RojPersonRef, voice: string) => call(who, 'POST', `/chat/${to.id}/messages`, { voice });
      expect((await send(rojda, azad, id)).json().code).toBe('VOICE_NOT_ARRIVED');
      storage.evidence.set(key(id), Buffer.from('<html>not a voice</html>'));
      expect((await send(rojda, azad, id)).json().code).toBe('INVALID_AUDIO');
      storage.evidence.set(key(id), m4a({ seconds: 3, seed: seed++ }));
      expect((await send(azad, rojda, id)).json().code).toBe('VOICE_NOT_FOUND');
      expect((await send(rojda, azad, id)).statusCode).toBeLessThan(300);
      expect((await send(rojda, azad, id)).json().code).toBe('VOICE_SENT');
    });

    it('refuses one that is too long, of another kind of file, or too large to be a voice', async () => {
      const long = await recorded(rojda, m4a({ seconds: 400, seed: seed++ }));
      expect((await call(rojda, 'POST', `/chat/${azad.id}/messages`, { voice: long })).json().code).toBe('AUDIO_TOO_LONG');
      for (const body of [{ type: 'image/png', bytes: 10, bars: '' }, { type: 'audio/mp4', bytes: 50_000_000, bars: '' }, { type: 'audio/mp4', bytes: 0, bars: '' }]) {
        expect((await call(rojda, 'POST', '/chat/voices', body)).statusCode).toBe(400);
      }
    });

    it('can be answered, and the answer says how long it was', async () => {
      const { id } = await said(rojda, azad);
      const answer = await call(azad, 'POST', `/chat/${rojda.id}/messages`, { body: 'Bi rastî?', replyTo: id });
      expect(answer.json().replyTo).toMatchObject({ id, kind: 'voice' });
      expect(answer.json().replyTo.voiceMs).toBeGreaterThan(3000);
    });

    it('is nobody else’s to hear, and not across a block', async () => {
      const stranger = await person('stranger');
      const leaving = await person('leaving');
      await befriend(pool, rojda.id, leaving.id);
      const { id } = await said(rojda, azad);
      expect((await listen(stranger, rojda, id)).statusCode).toBe(404);
      const toLeaving = await said(rojda, leaving);
      expect((await listen(leaving, rojda, toLeaving.id)).statusCode).toBe(200);
      await block(pool, rojda.id, leaving.id);
      expect((await listen(leaving, rojda, toLeaving.id)).statusCode).toBe(404);
    });

    it('goes with its file when it is taken back', async () => {
      const { id, voice } = await said(rojda, azad);
      expect((await call(rojda, 'DELETE', `/chat/${azad.id}/messages/${id}`)).statusCode).toBeLessThan(300);
      expect((await listen(azad, rojda, id)).statusCode).toBe(404);
      expect(await upload(voice)).toMatchObject({ confirmed: false });
      await sweepChatVoices(pool, storage);
      expect(await upload(voice)).toBeUndefined();
      expect(storage.evidence.has(key(voice))).toBe(false);
      expect((await messages(azad, rojda)).find((m) => m.id === id)).toMatchObject({ unsent: true, voice: null });
    });

    it('is closed to a teen whose parent switched chats off', async () => {
      const teen = await person('teen', { years: 15 });
      const parent = await person('parent');
      await befriend(pool, teen.id, rojda.id);
      const before = await said(rojda, teen);
      await linkParent(pool, parent.id, teen.id);
      await pool.query(`UPDATE parental_controls SET chat = false WHERE teen_id = $1`, [teen.id]);
      expect((await call(teen, 'POST', '/chat/voices', { type: 'audio/mp4', bytes: 900, bars: '' })).statusCode).toBe(403);
      expect((await listen(teen, rojda, before.id)).statusCode).toBe(403);
    });
  });

  describe(`after ${CHAT_VOICE_KEPT_DAYS} days`, () => {
    it('says so instead of playing, and its file is gone with the next sweep', async () => {
      const { id, voice } = await said(rojda, azad);
      const young = await said(rojda, azad);
      await pool.query(`UPDATE dm_messages SET created_at = now() - interval '91 days' WHERE id = $1`, [id]);
      await pool.query(`UPDATE media_uploads SET confirmed_at = now() - interval '91 days' WHERE key = $1`, [key(voice)]);
      expect((await messages(azad, rojda)).find((m) => m.id === id)).toMatchObject({ kind: 'voice', voice: { gone: true } });
      const refused = await listen(azad, rojda, id);
      expect(refused.statusCode).toBe(410);
      expect(refused.json().code).toBe('VOICE_GONE');
      await sweepChatVoices(pool, storage);
      expect(storage.evidence.has(key(voice))).toBe(false);
      expect(storage.evidence.has(key(young.voice))).toBe(true);
      // the message itself stays, to be answered and asked for again
      expect((await messages(azad, rojda)).find((m) => m.id === id)).toMatchObject({ kind: 'voice', voice: { gone: true } });
    });

    it('keeps the rows of files storage would not delete, for the next sweep', async () => {
      const { voice } = await said(rojda, azad);
      await pool.query(`UPDATE media_uploads SET confirmed_at = now() - interval '91 days' WHERE key = $1`, [key(voice)]);
      const down = { ...storage, deletePrivate: async () => Promise.reject(new Error('storage is down')) } as unknown as typeof storage;
      await expect(sweepChatVoices(pool, down)).rejects.toThrow('storage is down');
      expect(await upload(voice)).toMatchObject({ confirmed: true });
      await sweepChatVoices(pool, storage);
      expect(await upload(voice)).toBeUndefined();
    });

    it('takes a recording that was never sent after a day', async () => {
      const id = await recorded(rojda);
      await sweepChatVoices(pool, storage);
      expect(await upload(id)).toBeDefined();
      await pool.query(`UPDATE media_uploads SET created_at = now() - interval '25 hours' WHERE key = $1`, [key(id)]);
      await sweepChatVoices(pool, storage);
      expect(await upload(id)).toBeUndefined();
    });
  });

  describe('when it is reported', () => {
    const caseOf = (id: string): CaseSourceRow => ({
      id: '00000000-0000-4000-8000-000000000001',
      source: 'report',
      source_ref: id,
      subject_user_id: rojda.id,
      target_type: 'dm_message',
      target_id: id,
      evidence: {},
    });

    it('is kept to be listened to, with the ones around it only named', async () => {
      const around = await said(azad, rojda);
      const { id, voice } = await said(rojda, azad);
      const reported = await call(azad, 'POST', '/reports', { targetType: 'dm_message', targetId: id, category: 'harassment' });
      expect(reported.statusCode, reported.body).toBeLessThan(300);
      const row = await pool.query<{ evidence: { mediaKeys?: string[]; text?: string | null; context?: Array<{ id: string; body: string | null }> } }>(`SELECT evidence FROM reports WHERE target_id = $1`, [id]);
      expect(row.rows[0]?.evidence.mediaKeys).toEqual([key(voice)]);
      expect(row.rows[0]?.evidence.text).toMatch(/^Voice message, 0:0\d$/);
      expect(row.rows[0]?.evidence.context?.find((m) => m.id === around.id)?.body).toMatch(/^Voice message/);
      expect(await upload(voice)).toMatchObject({ kept: true });
      expect(await upload(around.voice)).toMatchObject({ kept: false });
      await call(rojda, 'DELETE', `/chat/${azad.id}/messages/${id}`);
      await pool.query(`UPDATE media_uploads SET confirmed_at = now() - interval '91 days' WHERE key = $1`, [key(voice)]);
      await sweepChatVoices(pool, storage);
      expect(storage.evidence.has(key(voice))).toBe(true);
    });

    it('is taken out by a moderator with the words in its place, and put back as it was', async () => {
      const { id } = await said(rojda, azad);
      const removed = await removeContent(pool, caseOf(id), azad.id);
      expect((await messages(azad, rojda)).find((m) => m.id === id)).toMatchObject({ kind: 'voice', body: MODERATED_MESSAGE_BODY, voice: null });
      expect((await listen(azad, rojda, id)).statusCode).toBe(404);
      await restoreContent(pool, removed);
      expect((await messages(azad, rojda)).find((m) => m.id === id)).toMatchObject({ body: null, voice: { bars: BARS } });
      expect((await listen(azad, rojda, id)).statusCode).toBe(200);
    });
  });

  it('is in the sender’s data export with a link, and in the other person’s without one', async () => {
    const { voice } = await said(rojda, azad);
    const url = async (k: string) => `link:${k}`;
    const own = await exportMessages(pool, rojda.id, undefined, url);
    const other = await exportMessages(pool, azad.id, undefined, url);
    expect(JSON.stringify(own)).toContain(`link:${key(voice)}`);
    expect(JSON.stringify(other)).not.toContain(key(voice));
  });

  it('stops at the day’s number, a smaller one for a new account', async () => {
    if (!app.redis) return;
    const fresh = await person('fresh', { newAccount: true });
    const start = () => call(fresh, 'POST', '/chat/voices', { type: 'audio/mp4', bytes: 900, bars: '' });
    for (let i = 0; i < 20; i++) expect((await start()).statusCode).toBe(201);
    const refused = await start();
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toMatchObject({ code: 'LIMIT_REACHED', details: { limit: 'voices_per_day', max: 20 } });
  });

  describe('in a group', () => {
    const group = async (owner: RojPersonRef, ...others: RojPersonRef[]): Promise<string> => {
      const { id } = await new GroupService(pool).create(owner.id, { name: 'Koma dengan' });
      await seatInGroup(pool, id, ...others.map((o) => o.id));
      return id;
    };
    const send = async (who: RojPersonRef, id: string) => call(who, 'POST', `/groups/${id}/chat`, { voice: await recorded(who) });

    it('is heard by its members and by nobody else', async () => {
      const id = await group(rojda, azad);
      const first = (await call(azad, 'GET', `/groups/${id}/chat`)).json() as { voices: boolean };
      expect(first.voices).toBe(true);
      const sent = await send(rojda, id);
      expect(sent.statusCode, sent.body).toBeLessThan(300);
      const link = (who: RojPersonRef) => call(who, 'GET', `/groups/${id}/chat/${sent.json().id}/voice`);
      expect((await link(azad)).statusCode).toBe(200);
      expect((await link(await person('outside'))).statusCode).toBe(404);
      const shown = (await call(azad, 'GET', `/groups/${id}/chat`)).json().messages as Array<Record<string, unknown>>;
      expect(shown.find((m) => m.id === sent.json().id)).toMatchObject({ kind: 'voice', body: null, voice: { bars: BARS } });
    });

    it('is closed where a young person would speak to somebody they do not know', async () => {
      const young = await person('young', { years: 15 });
      const known = await person('known');
      const unknown = await person('unknown');
      await befriend(pool, young.id, known.id);
      const id = await group(known, young);
      expect((await send(young, id)).statusCode).toBeLessThan(300);
      await seatInGroup(pool, id, unknown.id);
      const refused = await send(young, id);
      expect(refused.statusCode).toBe(403);
      expect(refused.json().code).toBe('VOICE_CLOSED');
      expect((await call(young, 'GET', `/groups/${id}/chat`)).json().voices).toBe(false);
      // what was said among friends stays among them
      const old = ((await call(unknown, 'GET', `/groups/${id}/chat`)).json().messages as Array<{ id: string; kind: string }>).find((m) => m.kind === 'voice');
      if (old) expect((await call(unknown, 'GET', `/groups/${id}/chat/${old.id}/voice`)).statusCode).toBe(403);
    });

    it('gives its file back when the channel’s message is deleted for good', async () => {
      const id = await group(rojda, azad);
      const voice = await recorded(rojda);
      await call(rojda, 'POST', `/groups/${id}/chat`, { voice });
      await pool.query(`DELETE FROM groups WHERE id = $1`, [id]);
      expect(await upload(voice)).toMatchObject({ confirmed: false });
    });
  });
});
