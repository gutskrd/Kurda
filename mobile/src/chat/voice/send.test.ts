import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
const files = vi.hoisted(() => ({ put: [] as { url: string; headers: Record<string, string> }[], answers: [] as (number | Error)[] }));
vi.mock('expo-file-system/legacy', () => ({
  FileSystemUploadType: { BINARY_CONTENT: 0 },
  getInfoAsync: async () => ({ exists: true, size: 48_000 }),
  uploadAsync: async (url: string, _uri: string, { headers }: { headers: Record<string, string> }) => {
    files.put.push({ url, headers });
    const answer = files.answers.shift() ?? 200;
    if (answer instanceof Error) throw answer;
    return { status: answer, body: '' };
  },
}));
import type { ApiClient } from '../../api/client';
import type { ApiResult } from '../../api/types';
import { sendVoice } from './send';

const STORE = 'https://store.test/voice?signed';
const signed = { 'content-type': 'audio/mp4', 'if-none-match': '*' };
let asked: unknown[] = [];
const client = {
  baseUrl: 'https://api.test',
  getAccessToken: async () => 'token',
  post: async (path: string, body: unknown) => {
    asked.push([path, body]);
    return { ok: true, data: { id: `voice-${asked.length}`, upload: { url: STORE, headers: signed } } };
  },
} as unknown as ApiClient;
const no = (code: string, status: number): ApiResult<never> => ({ ok: false, error: { kind: 'client', code, status, message: code } });

let takes = 0;
const take = () => ({ uri: `file:///cache/${(takes += 1)}.m4a`, ms: 4000, bars: '0123' });

beforeEach(() => {
  asked = [];
  files.put = [];
  files.answers = [];
});

describe('sending a voice', () => {
  it('puts the recording straight into storage, then sends the message that names it', async () => {
    const told: string[] = [];
    const sent = await sendVoice(client, take(), async (id) => (told.push(id), { ok: true, data: 'sent' }));
    expect(sent).toEqual({ ok: true, data: 'sent' });
    expect(asked).toEqual([['/chat/voices', { type: 'audio/mp4', bytes: 48_000, bars: '0123' }]]);
    expect(files.put).toEqual([{ url: STORE, headers: signed }]);
    expect(told).toEqual(['voice-1']);
  });

  it('goes by way of the server where storage cannot be reached', async () => {
    files.answers = [new Error('blocked'), 200];
    expect((await sendVoice(client, take(), async () => ({ ok: true, data: null }))).ok).toBe(true);
    expect(files.put[1]).toEqual({ url: 'https://api.test/chat/voices/voice-1', headers: { 'content-type': 'audio/mp4', authorization: 'Bearer token' } });
  });

  it('waits to be tried again when neither takes it, and nothing is sent', async () => {
    files.answers = [503, 503];
    const tell = vi.fn();
    const res = await sendVoice(client, take(), tell);
    expect(res.ok ? null : res.error.kind).toBe('network');
    expect(tell).not.toHaveBeenCalled();
  });

  it('does not put it there twice when only the message has to be tried again', async () => {
    const voice = take();
    await sendVoice(client, voice, async () => ({ ok: false, error: { kind: 'network', message: 'offline' } }));
    const again: string[] = [];
    await sendVoice(client, voice, async (id) => (again.push(id), { ok: true, data: null }));
    expect(files.put).toHaveLength(1);
    expect(again).toEqual(['voice-1']);
  });

  it('takes it there again after the server finds it is not in storage', async () => {
    const voice = take();
    const res = await sendVoice(client, voice, async () => no('VOICE_NOT_ARRIVED', 409));
    expect(res.ok ? null : res.error.kind).toBe('network');
    await sendVoice(client, voice, async () => ({ ok: true, data: null }));
    expect(files.put).toHaveLength(2);
  });

  it('hands on what the server refuses', async () => {
    const res = await sendVoice(client, take(), async () => no('LIMIT_REACHED', 429));
    expect(res.ok ? null : res.error.code).toBe('LIMIT_REACHED');
  });
});
